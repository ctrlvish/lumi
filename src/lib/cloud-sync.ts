import { db } from './db'

const syncTimeout = 15000
let pendingPull: Promise<void> | undefined

// A full pull registers newly added tables even when there are no local writes.
// Share the request between automatic setup and the Sync now button.
export function pullCloudChanges() {
    if (pendingPull) return pendingPull

    let timer: ReturnType<typeof setTimeout>
    const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Cloud sync timed out')), syncTimeout)
    })
    pendingPull = Promise.race([db.cloud.sync({ purpose: 'pull', wait: true }), timeout])
        .finally(() => {
            clearTimeout(timer)
            pendingPull = undefined
        })
    return pendingPull
}
