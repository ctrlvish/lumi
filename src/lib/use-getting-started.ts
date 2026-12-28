import { useCallback, useEffect, useState } from 'react'
import { liveQuery } from 'dexie'
import { db } from './db'

export const tasks = [
    { id: 'income', label: 'Log your income', detail: 'Start with this month’s pay. It sets your budget targets.' },
    { id: 'review', label: 'Review a transaction', detail: 'Open an entry in Transactions to check its details.' },
    { id: 'expense', label: 'Log an expense', detail: 'Add a purchase and choose a category.' },
    { id: 'categories', label: 'Explore categories', detail: 'See how your spending fits into needs, wants and savings.' },
    { id: 'account', label: 'Sign in to sync', detail: 'Lumi saves on this device, even offline. Sign in to sync across devices.' }
] as const

export type Task = typeof tasks[number]['id']
const storageKey = 'lumi-getting-started'
const collapsedKey = storageKey + '-collapsed'

function getCompleted() {
    const saved = localStorage.getItem(storageKey)?.split(',') ?? []
    return tasks.filter(task => saved.includes(task.id)).map(task => task.id)
}

export function useGettingStarted() {
    const [completed, setCompleted] = useState(getCompleted)
    const [collapsed, setCollapsed] = useState(() => localStorage.getItem(collapsedKey) === 'true')
    const done = completed.length === tasks.length
    const complete = useCallback((task: Task) => {
        setCompleted(previous => previous.includes(task) ? previous : [...previous, task])
    }, [])

    useEffect(() => {
        if (done) return
        const entries = liveQuery(async () => {
            const [income, expense] = await Promise.all([
                db.transactions.where('type').equals('income').first(),
                db.transactions.where('type').equals('expense').first()
            ])
            return { income, expense }
        }).subscribe(({ income, expense }) => {
            if (income) complete('income')
            if (expense) complete('expense')
        })
        const user = db.cloud.currentUser.subscribe(value => {
            if (value.isLoggedIn) complete('account')
        })
        return () => {
            entries.unsubscribe()
            user.unsubscribe()
        }
    }, [complete, done])

    useEffect(() => {
        localStorage.setItem(storageKey, completed.join(','))
    }, [completed])

    function setMinimised(value: boolean) {
        setCollapsed(value)
        localStorage.setItem(collapsedKey, String(value))
    }

    return { completed, complete, collapsed, setMinimised, done }
}

