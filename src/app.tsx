import { useEffect, useState } from 'react'
import { watchCloudBackups } from './lib/cloud-backups'
import { toast } from 'sonner'
import AppHeader from './components/app-header'
import TransactionDialog from './components/transaction-dialog'
import { Route, Routes, useLocation, useNavigate } from 'react-router'
import Dashboard from './pages/dashboard'
import Transactions from './pages/transactions'
import Settings from './pages/settings-page'
import PageTransition from './components/page-transition'
import type { Transaction, TransactionType } from './types'
import { AnimatePresence } from 'motion/react'
import CloudAuthDialog from './components/cloud-auth-dialog'
import Onboarding from './components/onboarding'
import { tourSteps } from './lib/tour-steps'

const HOW_TO_SEEN_KEY = 'budgeting-tool-how-to-seen'

function App() {
    useEffect(() => watchCloudBackups(() => toast.error('Could not save cloud backup')), [])
    const [isTransactionDialogOpen, setIsTransactionDialogOpen] = useState(false)
    const [selectedTransaction, setSelectedTransaction] = useState<Transaction | null>(null)
    const [initialTransactionType, setInitialTransactionType] = useState<TransactionType | null>(null)
    const [initialTransactionDate, setInitialTransactionDate] = useState<string | null>(null)
    const location = useLocation()
    const navigate = useNavigate()
    const [step, setStep] = useState<number | null>(() =>
        location.pathname === '/' && localStorage.getItem(HOW_TO_SEEN_KEY) !== 'true' ? 0 : null
    )

    function goToStep(index: number) {
        setStep(index)
        const path = tourSteps[index].path
        if (path !== location.pathname) navigate(path, { replace: step !== null })
    }

    function finishTour() {
        setStep(null)
        localStorage.setItem(HOW_TO_SEEN_KEY, 'true')
    }

    useEffect(() => {
        if (step === null) return
        window.addEventListener('popstate', finishTour)
        return () => window.removeEventListener('popstate', finishTour)
    }, [step])

    function handleNavigation(event: React.MouseEvent) {
        if (step === null || !(event.target instanceof Element)) return
        if (event.target.closest('a[href], [data-tour="account"] button')) {
            finishTour()
        }
    }

    function openTransactionDialog() {
        setSelectedTransaction(null)
        setInitialTransactionDate(null)
        setInitialTransactionType(null)
        setIsTransactionDialogOpen(true)
    }

    function openTransactionDialogForDate(date : string, initialType? : TransactionType) {
        setSelectedTransaction(null)
        setInitialTransactionDate(date)
        setInitialTransactionType(initialType ?? null)
        setIsTransactionDialogOpen(true)
    }

    function openEditTransaction(transaction : Transaction) {
        setSelectedTransaction(transaction)
        setInitialTransactionDate(null)
        setInitialTransactionType(null)
        setIsTransactionDialogOpen(true)
    }

    return (
        <div className="app-shell flex h-lvh flex-col overflow-hidden" onClickCapture={handleNavigation}>
            <AppHeader onLogTransaction={openTransactionDialog} />
            <div className="relative isolate min-h-0 flex-1 overflow-hidden">
                <AnimatePresence mode="sync" initial={false}>
                    <PageTransition key={location.pathname}>
                        <Routes location={location}>
                            <Route
                                path="/"
                                element={
                                    <Dashboard
                                        onLogTransaction={openTransactionDialogForDate}
                                    />
                                }
                            />
                            <Route
                                path="/transactions"
                                element={
                                    <Transactions
                                        onLogTransaction={openTransactionDialog}
                                        onEditTransaction={openEditTransaction}
                                    />
                                }
                            />
                            <Route
                                path="/settings"
                                element={
                                    <Settings
                                        onOpenHowTo={() => goToStep(0)}
                                    />
                                }
                            />
                        </Routes>
                    </PageTransition>
                </AnimatePresence>
            </div>
            <TransactionDialog
                open={isTransactionDialogOpen}
                onOpenChange={setIsTransactionDialogOpen}
                transaction={selectedTransaction}
                initialType={initialTransactionType}
                initialDate={initialTransactionDate}
            />
            <CloudAuthDialog />
            {step !== null && !isTransactionDialogOpen && location.pathname === tourSteps[step].path && (
                <Onboarding
                    key={step}
                    step={step}
                    onStep={goToStep}
                    onFinish={finishTour}
                />
            )}
        </div>
    )
}

export default App
