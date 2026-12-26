import { liveQuery } from 'dexie'
import { z } from 'zod'
import { db, type Backup } from './db'

const id = z.string().min(1)
const type = z.enum(['income', 'expense'])
const budget = z.object({
    version: z.literal(1),
    categories: z.array(z.object({
        id, name: z.string(), type, bucket: z.enum(['needs', 'wants', 'savings']).optional()
    })),
    budgetSettings: z.array(z.object({
        id, startingSavingsBalanceCents: z.int(),
        needs: z.number(), wants: z.number(), savings: z.number()
    })),
    transactionTemplates: z.array(z.object({
        id, name: z.string(), categoryId: id, amountCents: z.int()
    })),
    transactions: z.array(z.object({
        id, date: z.iso.date(), description: z.string(), categoryId: id,
        amountCents: z.int(), transactionTemplateId: id.optional(), type
    }))
})

export type Snapshot = z.infer<typeof budget>

export function parseSnapshot(data: string) {
    const snapshot = budget.parse(JSON.parse(data))
    for (const rows of [snapshot.categories, snapshot.budgetSettings, snapshot.transactionTemplates, snapshot.transactions]) {
        if (new Set(rows.map(row => row.id)).size !== rows.length) throw new Error('Duplicate IDs')
    }
    return snapshot
}

export function currentAccount() {
    const user = db.cloud.currentUser.value
    return user.isLoggedIn ? user.userId! : 'offline'
}

export const tables = [db.categories, db.budgetSettings, db.transactionTemplates, db.transactions]

export async function readBudget() {
    return budget.parse({
        version: 1,
        categories: await db.categories.toArray(),
        budgetSettings: await db.budgetSettings.toArray(),
        transactionTemplates: await db.transactionTemplates.toArray(),
        transactions: await db.transactions.toArray()
    })
}

export function exportBudget() {
    return db.transaction('r', tables, async () => JSON.stringify(await readBudget()))
}

export async function history(account: string) {
    const copies = await db.history.where('account').equals(account).toArray()
    return copies.sort((a, b) => b.created - a.created)
}

async function saveHistory(account: string, data: string) {
    const copies = await history(account)
    if (copies[0]?.data === data) return
    const copy: Backup = { id: crypto.randomUUID(), account, created: Date.now(), data }
    await db.history.add(copy)
    await db.history.bulkDelete(copies.slice(19).map(item => item.id))
}

export function watchBudget(onError: () => void) {
    const subscription = liveQuery(exportBudget).subscribe({
        next: () => {
            db.transaction('rw', [...tables, db.history], async () => {
                await saveHistory(currentAccount(), JSON.stringify(await readBudget()))
            }).catch(onError)
        },
        error: onError
    })
    return () => subscription.unsubscribe()
}

export async function restore(snapshot: Snapshot, account: string, transactionId?: string) {
    await db.transaction('rw', [...tables, db.history], async () => {
        if (account !== currentAccount()) throw new Error('Account changed')
        await saveHistory(account, JSON.stringify(await readBudget()))
        if (transactionId) {
            const transaction = snapshot.transactions.find(row => row.id === transactionId)
            if (!transaction) throw new Error('Missing transaction')
            const category = snapshot.categories.find(row => row.id === transaction.categoryId)
            if (category && !await db.categories.get(category.id)) await db.categories.add(category)
            await db.transactions.put(transaction)
        } else {
            for (const table of tables) await table.clear()
            await db.categories.bulkAdd(snapshot.categories)
            await db.budgetSettings.bulkAdd(snapshot.budgetSettings)
            await db.transactionTemplates.bulkAdd(snapshot.transactionTemplates)
            await db.transactions.bulkAdd(snapshot.transactions)
        }
        if (account !== currentAccount()) throw new Error('Account changed')
    })
}
