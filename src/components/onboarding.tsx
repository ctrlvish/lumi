import { useLayoutEffect, useState } from 'react'
import { Popover } from '@base-ui/react/popover'
import { useObservable } from 'dexie-react-hooks'
import { ArrowLeft, ArrowRight, X } from 'lucide-react'
import { db } from '@/lib/db'
import { tourSteps } from '@/lib/tour-steps'
import { Button } from './ui/button'
import './onboarding.css'

interface OnboardingProps {
    step: number
    onStep: (step: number) => void
    onFinish: () => void
}

function useAnchor(target: string) {
    const [anchor, setAnchor] = useState<HTMLElement | null>(null)

    useLayoutEffect(() => {
        let current: HTMLElement | null = null
        function findAnchor() {
            const next = Array.from(document.querySelectorAll<HTMLElement>('[data-tour="' + target + '"]'))
                .find(element => element.getClientRects().length > 0) ?? null
            if (next === current) return
            current = next
            current?.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' })
            setAnchor(current)
        }

        // Pages can mount after a route transition, and the + button changes with screen width.
        const observer = new MutationObserver(findAnchor)
        observer.observe(document.querySelector('.app-shell')!, {
            childList: true, subtree: true, attributes: true, attributeFilter: ['data-tour']
        })
        window.addEventListener('resize', findAnchor)
        const frame = requestAnimationFrame(findAnchor)
        return () => {
            cancelAnimationFrame(frame)
            observer.disconnect()
            window.removeEventListener('resize', findAnchor)
        }
    }, [target])

    return anchor
}

export default function Onboarding({ step, onStep, onFinish }: OnboardingProps) {
    const current = tourSteps[step]
    const anchor = useAnchor(current.target)
    const user = useObservable(db.cloud.currentUser)
    const last = step === tourSteps.length - 1
    const signedIn = last && user?.isLoggedIn

    if (!anchor) return null

    return (
        <Popover.Root open onOpenChange={(_, details) => {
            if (details.reason === 'escape-key' || details.reason === 'close-press') onFinish()
        }}>
            <Popover.Portal>
                <Popover.Positioner
                    anchor={anchor}
                    positionMethod="fixed"
                    side={current.target === 'account' ? 'top' : 'bottom'}
                    sideOffset={12}
                    collisionPadding={12}
                    className="tour-positioner"
                >
                    <Popover.Popup className="onboarding" initialFocus={false} finalFocus={false}>
                        <Popover.Arrow className="tour-arrow" />
                        <div className="flex items-center justify-between gap-2">
                            <Popover.Title>{current.title}</Popover.Title>
                            <Popover.Close render={<Button variant="plain" size="icon-sm" aria-label="Close tour" />}>
                                <X />
                            </Popover.Close>
                        </div>
                        <Popover.Description>
                            {signedIn ? 'Check your sync status here. Changes sync when you reconnect.' : current.text}
                        </Popover.Description>
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-xs text-muted-foreground tabular-nums">{step + 1} of {tourSteps.length}</span>
                            <div className="flex items-center gap-1">
                                {step > 0 && (
                                    <Button variant="plain" onClick={() => onStep(step - 1)}>
                                        <ArrowLeft /> Back
                                    </Button>
                                )}
                                <Button onClick={() => last ? onFinish() : onStep(step + 1)}>
                                    {last ? 'Done' : <>Next <ArrowRight /></>}
                                </Button>
                            </div>
                        </div>
                    </Popover.Popup>
                </Popover.Positioner>
            </Popover.Portal>
        </Popover.Root>
    )
}
