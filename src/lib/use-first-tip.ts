import { useState } from 'react'

export function useFirstTip(feature: string) {
    const key = 'lumi-tip-' + feature
    const [visible, setVisible] = useState(false)

    function showTip() {
        if (localStorage.getItem(key)) return
        setVisible(true)
        localStorage.setItem(key, 'true')
    }

    return { visible, showTip }
}
