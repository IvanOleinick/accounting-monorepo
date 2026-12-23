import {useState, type FormEvent} from 'react'
import {useAccountRequest, useAppDispatch, useAppSelector} from '../../app/hooks'
import {signIn, register} from '../../features/api/accountApi'
import {setProfile} from '../../features/user/userSlice'
import {passwordHint, readNames, validateLogin, validatePassword} from '../../utils/validation'
import NameFields from '../NameFields'

function Guest() {
    const [creating, setCreating] = useState(false)
    const dispatch = useAppDispatch()
    const expired = useAppSelector(state => state.user.status === 'expired')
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
                const profile = await register({login, password, ...readNames(data)})
                dispatch(setProfile(profile))
            } else {
                dispatch(setProfile(await signIn({login, password})))
            }
        })
    }

    return (
        <>
            <h1>{creating ? 'Create an account' : 'Sign in'}</h1>
            {expired && !creating && !error && (
                <p role="alert">Your session expired. Please sign in again.</p>
            )}
            <form key={creating ? 'register' : 'login'} onSubmit={submit} noValidate
                  aria-busy={pending} onReset={clearError}>
                <fieldset disabled={pending}>
                    <label>Login:
                        <input name="login" autoComplete="username" autoCapitalize="none"
                               spellCheck={false} required/>
                    </label>
                    <label>Password:
                        <input type="password" name="password" required
                               autoComplete={creating ? 'new-password' : 'current-password'}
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
                    <button type="button" className="link" onClick={() => {
                        clearError()
                        setCreating(!creating)
                    }}>
                        Switch to {creating ? 'Sign in' : 'Sign up'}
                    </button>
                </fieldset>
            </form>
        </>
    )
}

export default Guest
