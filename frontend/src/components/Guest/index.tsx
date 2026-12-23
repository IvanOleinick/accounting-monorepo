import {useState, type FormEvent} from 'react'
import {useAccountRequest, useAppDispatch, useAppSelector} from '../../app/hooks'
import {signIn, register} from '../../features/api/accountApi'
import {demo, sample} from '../../features/demo'
import {setProfile} from '../../features/user/userSlice'
import {passwordHint, readNames, validateLogin, validatePassword} from '../../utils/validation'
import NameFields from '../NameFields'
import {EndDemo, SampleDetails} from '../Demo'

function Guest() {
    const [creating, setCreating] = useState(false)
    const dispatch = useAppDispatch()
    const {status, demoExpiresAt} = useAppSelector(state => state.user)
    const {run, pending, error, clearError} = useAccountRequest()

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        void run(async () => {
            const login = String(data.get('login') ?? '').trim()
            const password = String(data.get('password') ?? '')
            if (!login || !password) throw new Error('Enter your login and password.')
            if (creating) {
                validateLogin(login)
                validatePassword(password)
                dispatch(setProfile(await register({login, password, ...readNames(data)})))
            } else {
                dispatch(setProfile(await signIn({login, password})))
            }
        })
    }

    function trySample() {
        void run(async () => {
            const {login, password} = sample
            const session = demoExpiresAt === null ? await register(sample) : await signIn({login, password})
            dispatch(setProfile(session))
        })
    }

    function switchForm() {
        clearError()
        setCreating(!creating)
    }

    if (demo && demoExpiresAt === null && !creating) {
        return (
            <section className="demo-start" aria-busy={pending}>
                <span className="demo-label">30-minute demo</span>
                <h1>Account management</h1>
                <p>Edit a profile, change its password and sign back in with a sample account.</p>
                <div className="demo-sample">
                    <span aria-hidden="true">AM</span>
                    <div><strong>Alex Morgan</strong><p>{sample.login}</p></div>
                </div>
                {status === 'expired' && <p role="status">Your demo ended. Start a new one below.</p>}
                {error && <p role="alert">{error}</p>}
                <button type="button" disabled={pending} onClick={trySample}>
                    {pending ? 'Starting demo…' : 'Try demo'}
                </button>
                <button type="button" className="link" disabled={pending} onClick={switchForm}>
                    Create a test account instead
                </button>
                <p className="demo-note">
                    Only this browser can access your demo. Test data expires after 30 minutes and is
                    deleted automatically. Never use personal details or a real password.
                </p>
            </section>
        )
    }

    return (
        <>
            <h1>{creating ? (demo ? 'Create a test account' : 'Create an account') : 'Sign in'}</h1>
            {demo && creating && (
                <p className="demo-note">Use fictional details and a throwaway password.
                    Your test account expires after 30 minutes.</p>
            )}
            {demo && !creating && (
                <>
                    <button type="button" className="secondary resume" disabled={pending} onClick={trySample}>
                        Resume sample account
                    </button>
                    <SampleDetails/>
                    <p className="demo-note">Changed the password or created your own account?
                        Enter your test credentials below.</p>
                </>
            )}
            {status === 'expired' && !creating && !error && (
                <p role="alert">Your session expired. Please sign in again.</p>
            )}
            <form key={creating ? 'register' : 'login'} onSubmit={submit} noValidate
                  aria-busy={pending} onReset={clearError} autoComplete={demo ? 'off' : undefined}>
                <fieldset disabled={pending}>
                    <label>Login:
                        <input name="login" autoComplete={demo ? 'off' : 'username'} autoCapitalize="none"
                               spellCheck={false} required/>
                    </label>
                    <label>Password:
                        <input type="password" name="password" required
                               autoComplete={demo ? 'off' : creating ? 'new-password' : 'current-password'}
                               aria-describedby={creating ? 'password-hint' : undefined}/>
                    </label>
                    {creating && (
                        <>
                            <small id="password-hint">{passwordHint}</small>
                            <NameFields/>
                        </>
                    )}
                    {error && <p role="alert">{error}</p>}
                    <div className="actions">
                        <button type="submit">{creating ? 'Sign up' : 'Sign in'}</button>
                        <button type="reset" className="secondary">Clear</button>
                    </div>
                    {(!demo || creating) && (
                        <button type="button" className="link" onClick={switchForm}>
                            {demo ? 'Back to demo' : creating ? 'Switch to Sign in' : 'Switch to Sign up'}
                        </button>
                    )}
                </fieldset>
            </form>
            {demo && !creating && <EndDemo pending={pending} run={run}/>}
        </>
    )
}

export default Guest
