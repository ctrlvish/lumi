import { useLayoutEffect, useRef } from 'react'
import { useObservable } from 'dexie-react-hooks'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { db } from '@/lib/db'
import { useSignIn } from '@/lib/use-sign-in'
import { Button } from './ui/button'
import { tourSteps } from '@/lib/tour-steps'
import './onboarding.css'

interface OnboardingProps {
    step: number
    onStep: (step: number) => void
    onFinish: () => void
    onIncome: () => void
    onExample: () => void
}

function useAnchor(target: string) {
    const ref = useRef<HTMLElement>(null)
    useLayoutEffect(() => {
        const card = ref.current!
        let anchor: HTMLElement | undefined
        let frame = 0
        const resize = new ResizeObserver(place)
        resize.observe(card)

        function place() {
            const next = Array.from(document.querySelectorAll<HTMLElement>('[data-tour~="' + target + '"]'))
                .find(element => element.getClientRects().length > 0)
            if (!next) return
            if (next !== anchor) {
                if (anchor) resize.unobserve(anchor)
                anchor = next
                resize.observe(anchor)
                anchor.scrollIntoView({ block: 'center', behavior: 'instant' })
            }

            const box = anchor.getBoundingClientRect()
            const width = card.offsetWidth
            const height = card.offsetHeight
            const center = box.left + box.width / 2
            const left = Math.max(12, Math.min(center - width / 2, window.innerWidth - width - 12))
            const above = box.bottom + height + 14 > window.innerHeight - 12 && box.top > height + 26
            const top = above ? box.top - height - 14 : box.bottom + 14
            card.style.left = left + 'px'
            card.style.top = Math.max(12, Math.min(top, window.innerHeight - height - 12)) + 'px'
            card.style.setProperty('--pointer', Math.max(18, Math.min(width - 18, center - left)) + 'px')
            const firstPlacement = !card.dataset.side
            card.dataset.side = above ? 'above' : 'below'
            if (firstPlacement) card.focus({ preventScroll: true })
        }

        function schedule() {
            cancelAnimationFrame(frame)
            frame = requestAnimationFrame(place)
        }

        const observer = new MutationObserver(schedule)
        observer.observe(document.querySelector('.app-shell')!, { childList: true, subtree: true })
        window.addEventListener('scroll', schedule, true)
        window.addEventListener('resize', schedule)
        place()
        return () => {
            cancelAnimationFrame(frame)
            observer.disconnect()
            resize.disconnect()
            window.removeEventListener('scroll', schedule, true)
            window.removeEventListener('resize', schedule)
        }
    }, [target])
    return ref
}

export default function Onboarding({ step, onStep, onFinish, onIncome, onExample }: OnboardingProps) {
    const user = useObservable(db.cloud.currentUser)
    const { handleLogin } = useSignIn()
    const current = tourSteps[step]
    const last = step === tourSteps.length - 1
    const signedIn = Boolean(user?.isLoggedIn)
    const ref = useAnchor(current.target)

    return (
        <aside ref={ref} className="onboarding" tabIndex={-1} aria-labelledby="tour-title"
            onKeyDown={event => {
                if (event.key === 'Escape') onFinish()
            }}>
            <div className="flex items-center justify-between gap-3">
                <span className="text-xs tabular-nums text-muted-foreground">{step + 1} of {tourSteps.length}</span>
                {!last && <Button variant="plain" size="sm" onClick={onFinish}>Skip</Button>}
            </div>
            <h2 id="tour-title">{last && signedIn ? 'Your account' : current.title}</h2>
            <p>{last && signedIn ? 'You’re signed in. Check your sync status here.' : current.text}</p>
            {step === 0 ? (
                <div className="tour-actions flex flex-wrap items-center gap-2">
                    <Button className="primary-action px-4" onClick={onIncome}>Log income</Button>
                    <Button variant="plain" onClick={onExample}>Show me an example</Button>
                </div>
            ) : (
                <div className="tour-actions flex flex-wrap items-center justify-between gap-2">
                    <Button variant="plain" onClick={() => onStep(step - 1)}>
                        <ArrowLeft /> Back
                    </Button>
                    {last && !signedIn && <Button variant="plain" onClick={onFinish}>Stay offline</Button>}
                    <Button className="primary-action px-4" onClick={() => {
                        if (!last) return onStep(step + 1)
                        onFinish()
                        if (!signedIn) void handleLogin()
                    }}>
                        {last ? signedIn ? 'Done' : 'Sign in' : <>Next <ArrowRight /></>}
                    </Button>
                </div>
            )}
        </aside>
    )
}
