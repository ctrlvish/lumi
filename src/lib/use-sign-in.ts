import { useState } from 'react'
import Dexie from 'dexie'
import { toast } from 'sonner'
import { db } from './db'

export function isUserCancellation(error : unknown) {
    return error instanceof Dexie.AbortError
        || (error instanceof Error && error.message.includes('User cancelled'))
}

export function useSignIn() {
    const [isLoggingIn, setIsLoggingIn] = useState(false)

    async function handleLogin() {
        setIsLoggingIn(true)

        try {
            await db.cloud.login()
            await db.cloud.sync({ wait: true, purpose: 'pull' })
        } catch (error) {
            if (isUserCancellation(error)) return

            console.error('failed to log in', error)
            toast.error('Couldn’t sign in')
        } finally {
            setIsLoggingIn(false)
        }
    }

    return { isLoggingIn, handleLogin }
}

