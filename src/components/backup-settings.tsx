import { useRef, useState } from 'react'
import { useLiveQuery, useObservable } from 'dexie-react-hooks'
import { Check, Copy, Download, RotateCcw } from 'lucide-react'
import { toast } from 'sonner'
import { cloudHistory, hasPendingBackups, restoreCloudBackup } from '@/lib/cloud-backups'
import { useSignIn } from '@/lib/use-sign-in'
import { db } from '@/lib/db'
import { currentAccount, exportBudget, parseSnapshot, restore, type Snapshot } from '@/lib/backups'
import { decryptBackup, encryptBackup } from '@/lib/backup-file'
import { Card, CardContent } from './ui/card'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog'

const timestamp = new Intl.DateTimeFormat(undefined, {
    month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
})

function formatVersion(created: number) {
    const date = new Date(created)
    if (date.getFullYear() === new Date().getFullYear()) return timestamp.format(date)
    return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

type Action =
    | { type: 'download', data: string, key: string, name: string }
    | { type: 'open', file: File }
    | { type: 'restore', snapshot: Snapshot, name: string }

export default function BackupSettings() {
    const user = useObservable(db.cloud.currentUser)
    const account = currentAccount()
    return <Recovery key={account} account={account} signedIn={Boolean(user?.isLoggedIn)} />
}

function useVersions(account: string, signedIn: boolean) {
    const sync = useObservable(db.cloud.syncState)
    const cloud = useLiveQuery(() => signedIn ? cloudHistory(account) : [], [account, signedIn], [])
    const queued = useLiveQuery(() => signedIn && hasPendingBackups(), [signedIn])
    const data = useLiveQuery(() => signedIn ? exportBudget() : '', [signedIn])
    const offline = sync?.phase === 'offline' || sync?.status === 'offline'
    const pending = sync?.phase !== 'in-sync' || queued !== false || cloud[0]?.data !== data
    const status = offline ? 'Offline. Backups resume when you reconnect.'
        : sync?.phase === 'error' ? 'Cloud sync failed. Check Account.'
        : pending ? 'Waiting to back up changes…' : ''
    return { copies: cloud, status }
}

function Recovery({ account, signedIn }: { account: string, signedIn: boolean }) {
    const { isLoggingIn, handleLogin } = useSignIn()
    const { copies, status } = useVersions(account, signedIn)
    const [selected, setSelected] = useState<string>()
    const [action, setAction] = useState<Action>()
    const [busy, setBusy] = useState(false)
    const [downloaded, setDownloaded] = useState(false)
    const [copied, setCopied] = useState(false)
    const fileInput = useRef<HTMLInputElement>(null)
    const copy = copies.find(item => item.id === selected) ?? copies[0]
    const label = copy ? new Date(copy.created).toLocaleString() : ''

    function preview() {
        if (!copy) return
        try {
            setAction({ type: 'restore', snapshot: parseSnapshot(copy.data), name: label })
        } catch {
            toast.error('Could not read this backup')
        }
    }

    async function run(task: () => Promise<void>, error: string) {
        setBusy(true)
        try {
            await task()
        } catch {
            toast.error(error)
        } finally {
            setBusy(false)
        }
    }

    return (
        <Card>
            <CardContent className="grid gap-3">
                {signedIn ? (
                    <div className="grid gap-3 min-[1100px]:grid-cols-[minmax(0,1fr)_auto]">
                        <Select value={copy?.id ?? null} onValueChange={id => setSelected(id ?? undefined)} disabled={!copy}>
                            <SelectTrigger aria-label="Backup version" className="w-full min-w-0 px-4">
                                <SelectValue placeholder="No backups yet">
                                    {copy && (copy === copies[0] ? 'Latest — ' + formatVersion(copy.created) : formatVersion(copy.created))}
                                </SelectValue>
                            </SelectTrigger>
                            <SelectContent alignItemWithTrigger={false} className="max-h-[264px]">
                                {copies.map((item, index) => (
                                    <SelectItem key={item.id} value={item.id} className="min-h-11 pl-3">
                                        {index === 0 ? 'Latest — ' : ''}{formatVersion(item.created)}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        <div className="grid grid-cols-2 gap-2">
                            <Button className="h-11 px-2 sm:px-5" disabled={!copy || Boolean(status)} onClick={preview}>
                                <RotateCcw /> Restore
                            </Button>
                            <Button className="h-11 px-2 sm:px-5" disabled={!copy} onClick={() => {
                                if (!copy) return
                                setDownloaded(false)
                                setCopied(false)
                                setAction({
                                    type: 'download', data: copy.data,
                                    key: crypto.randomUUID().replaceAll('-', ''),
                                    name: 'lumi-' + new Date(copy.created).toISOString().slice(0, 10) + '.lumi'
                                })
                            }}>
                                <Download /> Download
                            </Button>
                        </div>
                    </div>
                ) : (
                    <>
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                                <p className="font-medium">Sign in for automatic backups</p>
                                <p className="text-muted-foreground">Clearing site data removes your local budget.</p>
                            </div>
                            <Button className="w-full sm:w-auto" disabled={isLoggingIn} onClick={handleLogin}>
                                {isLoggingIn ? 'Signing in…' : 'Sign in'}
                            </Button>
                        </div>
                        <div className="flex flex-wrap items-center gap-3">
                            <Button className="h-11 w-full px-4 sm:w-auto" disabled={busy} onClick={() => run(async () => {
                                setDownloaded(false)
                                setCopied(false)
                                setAction({
                                    type: 'download', data: await exportBudget(),
                                    key: crypto.randomUUID().replaceAll('-', ''),
                                    name: 'lumi-' + new Date().toISOString().slice(0, 10) + '.lumi'
                                })
                            }, 'Could not prepare backup')}>
                                <Download /> Download backup
                            </Button>
                            <Button className="h-11 w-full px-4 sm:w-auto" onClick={() => fileInput.current?.click()}>
                                Open a backup file
                            </Button>
                        </div>
                    </>
                )}
                {signedIn && status && <p role="status" className="text-muted-foreground">{status}</p>}
                {signedIn && <Button variant="link" className="justify-self-start px-0" onClick={() => fileInput.current?.click()}>
                    Open a backup file
                </Button>}
                <input ref={fileInput} hidden type="file" accept=".lumi" onChange={event => {
                    const file = event.target.files?.[0]
                    event.target.value = ''
                    if (file) setAction({ type: 'open', file })
                }} />
            </CardContent>
            <Dialog disablePointerDismissal={action?.type === 'download'} open={Boolean(action)} onOpenChange={open => {
                if (!open && !busy) setAction(undefined)
            }}>
                <DialogContent className="min-w-0 grid-cols-1">
                    {action?.type === 'download' && (
                        <>
                            <DialogHeader>
                                <DialogTitle>Save your recovery key</DialogTitle>
                                <DialogDescription>
                                    You need this key to open your backup. Lumi only shows it once.
                                </DialogDescription>
                            </DialogHeader>
                            <div className="flex items-center justify-between gap-2 rounded-lg bg-muted px-3 py-2">
                                <code className="select-all text-xs leading-5 sm:text-sm">
                                    <span className="block">{action.key.slice(0, 16)}</span>
                                    <span className="block">{action.key.slice(16)}</span>
                                </code>
                                <Button variant="ghost" size="icon" className="size-10 shrink-0"
                                    aria-label={copied ? 'Key copied' : 'Copy recovery key'}
                                    title={copied ? 'Key copied' : 'Copy recovery key'}
                                    disabled={busy} onClick={() => run(async () => {
                                        await navigator.clipboard.writeText(action.key)
                                        setCopied(true)
                                    }, 'Select and copy the key manually')}>
                                    {copied ? <Check /> : <Copy />}
                                </Button>
                            </div>
                            <p role="status" className="text-sm text-muted-foreground">
                                {copied ? 'Key copied. Save it separately from the file.' : 'Copy and save the key before closing.'}
                            </p>
                            <Button className="h-11" disabled={busy} onClick={() => run(async () => {
                                const file = await encryptBackup(action.data, action.key)
                                const link = document.createElement('a')
                                link.href = URL.createObjectURL(file)
                                link.download = action.name
                                link.click()
                                setTimeout(() => URL.revokeObjectURL(link.href), 30000)
                                setDownloaded(true)
                            }, 'Could not download backup')}>
                                <Download /> {downloaded ? 'Download again' : 'Download'}
                            </Button>
                        </>
                    )}
                    {action?.type === 'open' && (
                        <form className="grid min-w-0 gap-4" onSubmit={event => {
                            event.preventDefault()
                            const key = String(new FormData(event.currentTarget).get('key'))
                            void run(async () => {
                                const snapshot = await decryptBackup(action.file, key.replace(/\s/g, ''))
                                setAction({ type: 'restore', snapshot, name: 'the selected file' })
                            }, 'Check the recovery key and file')
                        }}>
                            <DialogHeader>
                                <DialogTitle>Open backup</DialogTitle>
                                <DialogDescription className="break-all">{action.file.name}</DialogDescription>
                            </DialogHeader>
                            <label className="grid gap-2">
                                Recovery key
                                <Input name="key" autoComplete="off" spellCheck={false} required className="h-11" />
                            </label>
                            <Button className="h-11" disabled={busy} type="submit">Open backup</Button>
                        </form>
                    )}
                    {action?.type === 'restore' && (
                        <>
                            <DialogHeader>
                                <DialogTitle>Restore this backup?</DialogTitle>
                                <DialogDescription className="break-words">
                                    Replace your budget with {action.name}. {signedIn && 'Lumi will save your current budget before restoring.'}
                                </DialogDescription>
                            </DialogHeader>
                            <div className="grid grid-cols-2 gap-2">
                                <Button className="h-11" disabled={busy} onClick={() => setAction(undefined)}>Cancel</Button>
                                <Button className="h-11" variant="destructive" disabled={busy} onClick={() => run(async () => {
                                    if (signedIn) await restoreCloudBackup(action.snapshot, account)
                                    else await restore(action.snapshot, account)
                                    setSelected(undefined)
                                    setAction(undefined)
                                    toast.success('Budget restored')
                                }, 'Could not restore backup')}>
                                    Restore
                                </Button>
                            </div>
                        </>
                    )}
                </DialogContent>
            </Dialog>
        </Card>
    )
}
