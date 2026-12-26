import { liveQuery } from 'dexie'
import { currentAccount, exportBudget } from './backups'
import { encryptBackup } from './backup-file'
import { db } from './db'

declare global {
    interface Window {
        showDirectoryPicker?: (options: { mode: 'readwrite' }) => Promise<FileSystemDirectoryHandle>
    }
}

export async function watchFolder(password: string, onSaved: (time: number) => void, onStop: (failed: boolean) => void) {
    const account = currentAccount()
    const folder = await window.showDirectoryPicker!({ mode: 'readwrite' })
    if (account !== currentAccount()) throw new Error('Account changed')
    const name = 'lumi-' + crypto.randomUUID() + '.lumi'
    let stopped = false
    let pending = Promise.resolve()
    const changes = liveQuery(exportBudget).subscribe({
        next: data => {
            pending = pending.then(async () => {
                if (stopped || currentAccount() !== account) return
                const file = await encryptBackup(data, password)
                if (stopped || currentAccount() !== account) return
                const handle = await folder.getFileHandle(name, { create: true })
                if (stopped || currentAccount() !== account) return
                const stream = await handle.createWritable()
                await stream.write(file)
                await stream.close()
                if (!stopped) onSaved(Date.now())
            }).catch(() => stop(true))
        },
        error: () => stop(true)
    })
    const user = db.cloud.currentUser.subscribe(() => {
        if (currentAccount() !== account) stop(false)
    })

    function stop(failed: boolean) {
        if (stopped) return
        stopped = true
        changes.unsubscribe()
        user.unsubscribe()
        onStop(failed)
    }

    return () => stop(false)
}
