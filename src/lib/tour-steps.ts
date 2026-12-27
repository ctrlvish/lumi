function mobileInstallSteps() {
    if (typeof window === 'undefined' || window.matchMedia('(display-mode: standalone)').matches) return []
    if ('standalone' in navigator && navigator.standalone === true) return []

    const { userAgent, maxTouchPoints } = navigator
    const isIOS = /iPhone|iPad|iPod/i.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1)
    const isAndroid = /Android/i.test(userAgent)
    if (!isIOS && !isAndroid) return []

    return [{
        path: '/settings', target: 'install', title: 'Add Lumi to your Home Screen',
        text: isIOS
            ? 'In Safari, tap Share → Add to Home Screen. Turn on Open as Web App, then tap Add.'
            : 'In Chrome, tap ⋮ → Install and create shortcut → Install.'
    }]
}

export const tourSteps = [
    {
        path: '/', target: 'add', title: 'Start with income',
        text: 'Use + to log your salary and expenses. Lumi saves changes on this device, even offline.'
    },
    {
        path: '/', target: 'month', title: 'One month at a time',
        text: 'Each month’s income sets its targets. Use the arrows to switch months.'
    },
    {
        path: '/', target: 'balance', title: 'Left to spend',
        text: 'Lumi subtracts your spending and savings target from your income.'
    },
    {
        path: '/transactions', target: 'search', title: 'Find a transaction',
        text: 'Search by description or amount. Select an entry to edit or delete it.'
    },
    {
        path: '/settings', target: 'targets', title: 'Set your split',
        text: 'Choose how much of your income goes to needs, wants and savings.'
    },
    ...mobileInstallSteps(),
    {
        path: '/settings', target: 'account', title: 'Sync across devices',
        text: 'Sign in to keep your budget in sync. You can still use Lumi offline.'
    }
]
