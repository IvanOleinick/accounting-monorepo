import {useState} from 'react'
import {useAppDispatch} from '../app/hooks'
import {sample} from '../features/demo'
import {resetDemo} from '../features/api/accountApi'
import {demoReset} from '../features/user/userSlice'

type Action = {
    pending: boolean
    run: (operation: () => Promise<void>) => Promise<void>
}

export function DemoBanner({expiresAt}: {expiresAt: number}) {
    const end = new Date(expiresAt)
    return (
        <aside className="demo-banner">
            <span className="demo-label">Private demo</span>
            <span>Ends at <time dateTime={end.toISOString()}>
                {end.toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})}
            </time></span>
            <p>Use fictional details and a throwaway password.</p>
        </aside>
    )
}

export function SampleDetails() {
    return (
        <details className="demo-details">
            <summary>Sample login and original password</summary>
            <dl>
                <dt>Login</dt><dd><code>{sample.login}</code></dd>
                <dt>Password</dt><dd><code>{sample.password}</code></dd>
            </dl>
        </details>
    )
}

export function EndDemo({pending, run}: Action) {
    const [confirming, setConfirming] = useState(false)
    const dispatch = useAppDispatch()
    function remove() {
        void run(async () => {
            await resetDemo()
            dispatch(demoReset())
        })
    }
    return (
        <div className="demo-end">
            {confirming ? (
                <>
                    <p>Permanently delete this test account and any changes you made?</p>
                    <div className="actions">
                        <button type="button" className="delete" disabled={pending} onClick={remove}>
                            Delete now
                        </button>
                        <button type="button" className="secondary" disabled={pending}
                                onClick={() => setConfirming(false)}>Cancel</button>
                    </div>
                </>
            ) : (
                <button type="button" className="link" disabled={pending}
                        onClick={() => setConfirming(true)}>End demo and delete data</button>
            )}
        </div>
    )
}
