import { liveQuery } from 'dexie'
import { currentAccount, exportBudget, readBudget, restore, tables, type Snapshot } from './backups'
import { db, type Backup } from './db'
import { pullCloudChanges } from './cloud-sync'

export async function cloudHistory(account: string) {
    const copies = await db.backups.where('account').equals(account).toArray()
    return copies.sort((a, b) => b.created - a.created)
}

// Dexie Cloud can still report in-sync between a local write and the next push.
export async function hasPendingBackups() {
    return (await db.table('$backups_mutations').count()) > 0
}

export function expiredCopies(copies: Backup[], now: number) {
    const days = new Set<string>()
    const months = new Set<string>()
    const today = new Date(now)
    const currentMonth = today.getUTCFullYear() * 12 + today.getUTCMonth()
    return copies.filter((copy, index) => {
        const created = new Date(copy.created)
        const month = created.getUTCFullYear() * 12 + created.getUTCMonth()
        const day = created.toISOString().slice(0, 10)
        const daily = now - copy.created < 30 * 86400000 && !days.has(day)
        const monthly = currentMonth - month < 12 && !months.has(day.slice(0, 7))
        days.add(day)
        months.add(day.slice(0, 7))
        return index >= 20 && !daily && !monthly
    })
}

function readyForBackup(account: string) {
    const sync = db.cloud.syncState.value
    const persisted = db.cloud.persistedSyncState.value
    return currentAccount() === account && sync.phase === 'in-sync' && sync.status !== 'offline'
        && persisted?.realms.includes(account) && persisted.syncedTables.includes('backups')
}

export async function saveCloudBackup() {
    const user = db.cloud.currentUser.value
    const account = user.userId
    if (!user.isLoggedIn || !account || !readyForBackup(account)) return
    await db.transaction('rw', [...tables, db.backups], async () => {
        await saveVersion(account)
    })
}

async function saveVersion(account: string) {
    const data = JSON.stringify(await readBudget())
    const copies = await cloudHistory(account)
    if (!readyForBackup(account)) throw new Error('Cloud sync pending')
    const created = Date.now()
    if (copies[0]?.data !== data) {
        const copy = { id: crypto.randomUUID(), account, created, data, owner: account, realmId: account }
        await db.backups.add(copy)
        copies.unshift(copy)
    }
    const expired = expiredCopies(copies, created)
    if (expired.length) await db.backups.bulkDelete(expired.map(copy => copy.id))
}

export async function restoreCloudBackup(snapshot: Snapshot, account: string) {
    await db.transaction('rw', [...tables, db.backups], async () => {
        await saveVersion(account)
        await restore(snapshot, account)
    })
}

export function watchCloudBackups(onError: () => void) {
    let timer: ReturnType<typeof setTimeout>
    let setupAccount: string | undefined

    function schedule() {
        clearTimeout(timer)
        const user = db.cloud.currentUser.value
        const sync = db.cloud.syncState.value
        const persisted = db.cloud.persistedSyncState.value
        if (!user.isLoggedIn || !user.userId) {
            setupAccount = undefined
            return
        }
        if (sync.phase !== 'in-sync' || sync.status === 'offline' || !persisted?.realms.includes(user.userId)) return

        if (!persisted.syncedTables.includes('backups')) {
            // An empty new table has nothing to push. Request its initial pull once per account.
            if (setupAccount !== user.userId) {
                setupAccount = user.userId
                void pullCloudChanges().catch(onError)
            }
            return
        }
        timer = setTimeout(() => saveCloudBackup().catch(onError), 1000)
    }
    const budget = liveQuery(exportBudget).subscribe({ next: schedule, error: onError })
    const sync = db.cloud.syncState.subscribe(schedule)
    const user = db.cloud.currentUser.subscribe(schedule)
    const persisted = db.cloud.persistedSyncState.subscribe(schedule)
    return () => {
        clearTimeout(timer)
        budget.unsubscribe()
        sync.unsubscribe()
        user.unsubscribe()
        persisted.unsubscribe()
    }
}
