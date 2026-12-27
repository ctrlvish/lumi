import { useObservable } from 'dexie-react-hooks'
import { useState } from 'react'
import { isUserCancellation, useSignIn } from '@/lib/use-sign-in'
import { db } from '@/lib/db'
import {
    Card,
    CardContent
} from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle
} from '@/components/ui/alert-dialog'
import { toast } from 'sonner'

function getSyncDescription(
    isLoggedIn : boolean,
    phase : typeof db.cloud.syncState.value.phase | undefined,
    license : typeof db.cloud.syncState.value.license | undefined
) {
    if (!isLoggedIn) return 'Your budget is stored on this device'

    if (license === 'expired') {
        return 'Cloud access expired — refresh after assigning a production seat'
    }

    if (license === 'deactivated') {
        return 'Cloud access is deactivated for this account'
    }

    if (!phase || phase === 'initial' || phase === 'not-in-sync') {
        return 'Checking cloud sync status…'
    }

    if (phase === 'pushing' || phase === 'pulling') {
        return 'Syncing your budget…'
    }

    if (phase === 'in-sync') {
        return 'Your budget is up to date across devices'
    }

    if (phase === 'offline') {
        return 'Offline — changes will sync when you reconnect'
    }

    return 'Cloud sync failed — your data is still stored on this device'
}

export default function AccountSettings() {
    const user = useObservable(db.cloud.currentUser)
    const syncState = useObservable(db.cloud.syncState)
    const [isLogoutOpen, setIsLogoutOpen] = useState(false)
    const [isLoggingOut, setIsLoggingOut] = useState(false)
    const { isLoggingIn, handleLogin } = useSignIn()
    const [isSyncing, setIsSyncing] = useState(false)
    const isLoggedIn = Boolean(user?.isLoggedIn)
    const isSyncInProgress = isSyncing
        || syncState?.phase === 'pushing'
        || syncState?.phase === 'pulling'
    const licenseStatus = syncState?.license ?? user?.license?.status
    const syncDescription = getSyncDescription(
        isLoggedIn,
        syncState?.phase,
        licenseStatus
    )

    async function handleLogout() {
        setIsLoggingOut(true)

        try {
            await db.cloud.logout()
            setIsLogoutOpen(false)
        } catch (error) {
            if (isUserCancellation(error)) return

            console.error('failed to log out', error)
            toast.error('Couldn’t log out')
        } finally {
            setIsLoggingOut(false)
        }
    }

    async function handleSync() {
        setIsSyncing(true)

        try {
            await db.cloud.login()
            await db.cloud.sync({ wait: true, purpose: 'pull' })
            toast.success('Budget is up to date')
        } catch (error) {
            if (isUserCancellation(error)) return

            console.error('failed to sync budget', error)
            toast.error('Couldn’t sync budget. Your data is still on this device.')
        } finally {
            setIsSyncing(false)
        }
    }

    return (
        <Card>
            <CardContent className="flex flex-wrap items-center justify-between gap-4">
                <div className="grid min-w-0 gap-1.5">
                    {isLoggedIn && (
                        <p className="break-all font-medium">{user?.email ?? user?.userId}</p>
                    )}
                    <p aria-live="polite" className={isLoggedIn ? 'text-muted-foreground' : 'font-medium'}>
                        {syncDescription}
                    </p>
                    {!isLoggedIn && (
                        <p className="text-muted-foreground">
                            Clearing this site’s data will delete your local budget.
                        </p>
                    )}
                </div>
                {isLoggedIn ? (
                    <div className="flex flex-wrap gap-2">
                        <Button variant="secondary" className="px-4" disabled={isSyncInProgress} onClick={handleSync}>
                            {isSyncInProgress ? 'Syncing…' : 'Sync now'}
                        </Button>
                        <Button className="px-4" onClick={() => setIsLogoutOpen(true)}>
                            Log out
                        </Button>
                    </div>
                ) : (
                    <Button className="w-full px-4 sm:w-auto" onClick={handleLogin} disabled={isLoggingIn}>
                        {isLoggingIn ? 'Signing in…' : 'Sign in to sync'}
                    </Button>
                )}
            </CardContent>
            <AlertDialog
                open={isLogoutOpen}
                onOpenChange={setIsLogoutOpen}
            >
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Log out?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Logging out clears this device’s budget. Synced data and cloud backups
                            return when you sign in again.
                        </AlertDialogDescription>
                    </AlertDialogHeader>

                    <AlertDialogFooter className="bg-popover">
                        <AlertDialogCancel
                            disabled={isLoggingOut}
                        >Cancel</AlertDialogCancel>
                        <AlertDialogAction 
                            onClick={handleLogout}
                            disabled={isLoggingOut}
                        >Log out
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </Card>
    )
}
