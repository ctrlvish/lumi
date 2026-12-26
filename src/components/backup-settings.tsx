import { useState, useSyncExternalStore } from 'react'
import { useLiveQuery, useObservable } from 'dexie-react-hooks'
import { toast } from 'sonner'
import { cloudHistory, hasPendingBackups } from '@/lib/cloud-backups'
import { watchFolder } from '@/lib/folder-backup'
import { db } from '@/lib/db'
import { currentAccount, exportBudget, history, parseSnapshot, restore, type Snapshot } from '@/lib/backups'
import { decryptBackup, encryptBackup } from '@/lib/backup-file'
import { Card, CardContent, CardHeader, CardTitle } from './ui/card'
import { Button } from './ui/button'
import { Input } from './ui/input'

export default function BackupSettings() {
    const user = useObservable(db.cloud.currentUser)
    const account = currentAccount()
    return <Recovery key={account} account={account} signedIn={Boolean(user?.isLoggedIn)} />
}

function Recovery({ account, signedIn }: { account: string, signedIn: boolean }) {
    const copies = useLiveQuery(() => history(account), [account], [])
    const [preview, setPreview] = useState<Snapshot>()
    const [password, setPassword] = useState('')
    const [busy, setBusy] = useState(false)
    const [selected, setSelected] = useState('')

    async function run(action: () => Promise<void>, error: string) {
        setBusy(true)
        try {
            await action()
        } catch {
            toast.error(error)
        } finally {
            setBusy(false)
        }
    }

    function show(snapshot: Snapshot) {
        setSelected('')
        setPreview(snapshot)
        setPassword('')
    }

    async function download() {
        const file = await encryptBackup(await exportBudget(), password)
        const link = document.createElement('a')
        link.href = URL.createObjectURL(file)
        link.download = 'lumi-' + new Date().toISOString().slice(0, 10) + '.lumi'
        link.click()
        setTimeout(() => URL.revokeObjectURL(link.href), 30000)
        setPassword('')
    }

    function recover() {
        if (!preview) return
        const message = selected
            ? 'Restore this transaction? This replaces any existing version of it.'
            : 'Replace your entire budget with this backup? Changes will sync if you are signed in.'
        if (!window.confirm(message)) return
        void run(async () => {
            await restore(preview, account, selected)
            setPreview(undefined)
            toast.success('Backup restored')
        }, 'Restore failed. Your budget was left intact.')
    }

    return (
        <Card>
            <CardHeader>
                <CardTitle>Backups</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4">
                <p className="text-muted-foreground">
                    Lumi keeps up to 20 recent versions in this browser. Logging out or clearing site data
                    removes them. Save an encrypted file elsewhere and keep your password safe.
                </p>
                <fieldset disabled={busy} className="grid gap-3">
                    <label className="grid gap-1">
                        Backup password
                        <Input type="password" autoComplete="off" value={password}
                            onChange={event => setPassword(event.target.value)} />
                    </label>
                    <div className="flex flex-wrap gap-2">
                        <Button disabled={password.length < 8 || busy}
                            onClick={() => run(download, 'Could not create backup')}>
                            Download backup
                        </Button>
                        <Button disabled={!password || busy} onClick={() => document.getElementById('backup-file')?.click()}>
                            Open backup
                        </Button>
                        <input hidden id="backup-file" type="file" accept=".lumi" onChange={event => {
                            const file = event.target.files?.[0]
                            event.target.value = ''
                            if (file) void run(async () => show(await decryptBackup(file, password)),
                                'Check your password and backup file')
                        }} />
                    </div>
                    {window.showDirectoryPicker && <FolderBackup password={password} clear={() => setPassword('')} />}
                    <p className="text-muted-foreground">Use at least 8 characters for a new backup.</p>
                    {signedIn && <CloudHistory account={account} show={show} />}
                    <label className="grid gap-1">
                        Browser history
                        <select className="min-w-0 rounded-lg border bg-background p-2" value=""
                            onChange={event => {
                                const copy = copies.find(item => item.id === event.target.value)
                                if (copy) show(parseSnapshot(copy.data))
                            }}>
                            <option value="">Choose a version</option>
                            {copies.map(copy => (
                                <option key={copy.id} value={copy.id}>{new Date(copy.created).toLocaleString()}</option>
                            ))}
                        </select>
                    </label>
                    {preview && (
                        <div className="grid gap-3 border-t pt-4">
                            <p>{preview.transactions.length} transactions · {preview.categories.length} categories · {preview.transactionTemplates.length} shortcuts</p>
                            <label className="grid gap-1">
                                Restore
                                <select className="min-w-0 rounded-lg border bg-background p-2" value={selected}
                                    onChange={event => setSelected(event.target.value)}>
                                    <option value="">Entire budget</option>
                                    {preview.transactions.map(row => (
                                        <option key={row.id} value={row.id}>
                                            {row.date} · {row.description} · {(row.amountCents / 100).toFixed(2)}
                                        </option>
                                    ))}
                                </select>
                            </label>
                            <div className="flex gap-2">
                                <Button variant="destructive" onClick={recover}>Restore</Button>
                                <Button onClick={() => setPreview(undefined)}>Cancel</Button>
                            </div>
                        </div>
                    )}
                </fieldset>
            </CardContent>
        </Card>
    )
}

function CloudHistory({ account, show }: { account: string, show: (snapshot: Snapshot) => void }) {
    const sync = useObservable(db.cloud.syncState)
    const copies = useLiveQuery(() => cloudHistory(account), [account], [])
    const data = useLiveQuery(exportBudget)
    const latest = copies[0]
    const queued = useLiveQuery(hasPendingBackups)
    const offline = sync?.phase === 'offline' || sync?.status === 'offline'
    const confirmed = sync?.phase === 'in-sync' && !offline && queued === false
    const pending = !confirmed || !latest || latest.data !== data

    return (
        <div className="grid gap-1">
            <label className="grid gap-1">
                Cloud history
                <select className="min-w-0 rounded-lg border bg-background p-2" value=""
                    onChange={event => {
                        const copy = copies.find(item => item.id === event.target.value)
                        if (!copy) return
                        try {
                            show(parseSnapshot(copy.data))
                        } catch {
                            toast.error('Could not read this backup')
                        }
                    }}>
                    <option value="">Choose a version</option>
                    {copies.map(copy => (
                        <option key={copy.id} value={copy.id}>{new Date(copy.created).toLocaleString()}</option>
                    ))}
                </select>
            </label>
            <p className="text-muted-foreground" role="status">
                {confirmed && latest && 'Latest cloud backup ' + new Date(latest.created).toLocaleString() + '. '}
                {sync?.phase === 'error' ? 'Cloud sync failed. Check Account.' :
                    offline ? 'Offline. Backups resume when you reconnect.' :
                    pending ? 'Waiting for cloud backup…' : 'All changes backed up.'}
            </p>
        </div>
    )
}

let stopFolder: (() => void) | undefined
let folderStatus = { active: false, saved: 0 }
const listeners = new Set<() => void>()

function subscribeFolder(listener: () => void) {
    listeners.add(listener)
    return () => listeners.delete(listener)
}

function updateFolder(active: boolean, saved = 0) {
    folderStatus = { active, saved }
    listeners.forEach(listener => listener())
}

function FolderBackup({ password, clear }: { password: string, clear: () => void }) {
    const { active, saved } = useSyncExternalStore(subscribeFolder, () => folderStatus)
    const [starting, setStarting] = useState(false)

    async function start() {
        setStarting(true)
        try {
            stopFolder = await watchFolder(password, time => {
                updateFolder(true, time)
            }, failed => {
                stopFolder = undefined
                updateFolder(false)
                if (failed) toast.error('Folder backup stopped. Check folder access.')
            })
            updateFolder(true)
            clear()
        } catch (error) {
            if (!(error instanceof DOMException && error.name === 'AbortError')) {
                toast.error('Could not open folder')
            }
        } finally {
            setStarting(false)
        }
    }

    return (
        <div className="grid gap-2">
            {active ? (
                <>
                    <p>{saved ? 'Folder saved ' + new Date(saved).toLocaleString() : 'Saving to folder…'}</p>
                    <Button onClick={() => stopFolder?.()}>Stop folder backups</Button>
                </>
            ) : (
                <Button disabled={password.length < 8 || starting} onClick={start}>Choose backup folder</Button>
            )}
            <p className="text-muted-foreground">Update one encrypted file as you edit. Reconnect after reloading or closing this tab.</p>
        </div>
    )
}
