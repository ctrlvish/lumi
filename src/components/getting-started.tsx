import { ArrowUpRight, Check, ChevronUp, Circle, X } from 'lucide-react'
import { tasks, type Task, type useGettingStarted } from '@/lib/use-getting-started'
import { Button } from './ui/button'
import './getting-started.css'

interface GettingStartedProps {
    progress: ReturnType<typeof useGettingStarted>
    onTask: (task: Task) => void
}

export default function GettingStarted({ progress, onTask }: GettingStartedProps) {
    const { completed, collapsed, setMinimised, done } = progress
    const next = tasks.find(task => !completed.includes(task.id))
    if (done || !next) return null

    const count = completed.length + '/' + tasks.length
    if (collapsed) {
        return (
            <Button className="getting-started-toggle" onClick={() => setMinimised(false)}
                aria-expanded={false} aria-label={'Getting started, ' + count + ' complete'}>
                <span className="guide-progress" aria-hidden="true">{count}</span>
                Getting started <ChevronUp />
            </Button>
        )
    }

    return (
        <aside className="getting-started" aria-labelledby="getting-started-title">
            <div className="guide-heading">
                <h2 id="getting-started-title">Getting started</h2>
                <span className="guide-count" aria-live="polite">{count} complete</span>
                <Button variant="plain" size="icon-sm" aria-label="Collapse getting started"
                    onClick={() => setMinimised(true)}>
                    <X />
                </Button>
            </div>
            <ol>
                {tasks.map(task => {
                    const checked = completed.includes(task.id)
                    const current = next.id === task.id
                    return (
                        <li key={task.id}>
                            <button className="guide-task" type="button" disabled={checked}
                                aria-current={current ? 'step' : undefined}
                                onClick={() => onTask(task.id)}>
                                {checked ? (
                                    <span className="guide-check"><Check size={13} strokeWidth={3} /><span className="sr-only">Complete</span></span>
                                ) : <Circle className="guide-circle" size={17} strokeDasharray="3 3" />}
                                <span>{task.label}</span>
                                {!checked && <ArrowUpRight className="guide-arrow" size={16} />}
                            </button>
                            {current && <p>{task.detail}</p>}
                            {current && task.id === 'account' && (
                                <Button variant="plain" className="ml-6 mb-2" onClick={() => progress.complete('account')}>
                                    Skip for now
                                </Button>
                            )}
                        </li>
                    )
                })}
            </ol>
        </aside>
    )
}
