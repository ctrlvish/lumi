import { useRef, useState } from 'react'
import { useObservable } from 'dexie-react-hooks'
import { Check, Copy, Download } from 'lucide-react'
import { toast } from 'sonner'
import { db } from '@/lib/db'
import { currentAccount, exportBudget, restore, type Snapshot } from '@/lib/backups'
import { decryptBackup, encryptBackup } from '@/lib/backup-file'
import { Card, CardContent } from './ui/card'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog'
import { useSignIn } from '@/lib/use-sign-in'

type Action =
    | { type: 'download', data: string, key: string, name: string }
    | { type: 'open', file: File }
    | { type: 'restore', snapshot: Snapshot, name: string }

export default function BackupSettings() {
    const user = useObservable(db.cloud.currentUser)
    const account = currentAccount()
    return <Recovery key={account} account={account} signedIn={Boolean(user?.isLoggedIn)} />
}

function Recovery({ account, signedIn }: { account: string, signedIn: boolean }) {
    const { isLoggingIn, handleLogin } = useSignIn()
    const [action, setAction] = useState<Action>()
    const [busy, setBusy] = useState(false)
    const [downloaded, setDownloaded] = useState(false)
    const [copied, setCopied] = useState(false)
    const fileInput = useRef<HTMLInputElement>(null)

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
                {!signedIn && (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <p className="font-medium">Sign in for automatic backups</p>
                            <p className="text-muted-foreground">Clearing site data removes your local budget.</p>
                        </div>
                        <Button className="w-full sm:w-auto" disabled={isLoggingIn} onClick={handleLogin}>
                            {isLoggingIn ? 'Signing in…' : 'Sign in'}
                        </Button>
                    </div>
                )}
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
                                    Replace your entire budget with {action.name}?
                                </DialogDescription>
                            </DialogHeader>
                            <div className="grid grid-cols-2 gap-2">
                                <Button className="h-11" disabled={busy} onClick={() => setAction(undefined)}>Cancel</Button>
                                <Button className="h-11" variant="destructive" disabled={busy} onClick={() => run(async () => {
                                    await restore(action.snapshot, account)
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
