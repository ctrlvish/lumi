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
    {
        path: '/settings', target: 'account', title: 'Sync across devices',
        text: 'Sign in to keep your budget in sync. You can still use Lumi offline.'
    }
]
