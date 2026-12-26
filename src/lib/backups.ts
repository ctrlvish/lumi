import { z } from 'zod'
import { db } from './db'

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

export async function restore(snapshot: Snapshot, account: string) {
    await db.transaction('rw', tables, async () => {
        if (account !== currentAccount()) throw new Error('Account changed')
        for (const table of tables) await table.clear()
        await db.categories.bulkAdd(snapshot.categories)
        await db.budgetSettings.bulkAdd(snapshot.budgetSettings)
        await db.transactionTemplates.bulkAdd(snapshot.transactionTemplates)
        await db.transactions.bulkAdd(snapshot.transactions)
        if (account !== currentAccount()) throw new Error('Account changed')
    })
}
