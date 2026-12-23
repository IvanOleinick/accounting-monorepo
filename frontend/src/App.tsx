import {useEffect} from 'react'
import {Navigate, Route, Routes} from 'react-router'
import {useAppDispatch, useAppSelector} from './app/hooks'
import {restoreSession, sessionExpired} from './features/user/userSlice'
import {demo} from './features/demo'
import {watchDemoChanges} from './features/api/accountApi'
import {DemoBanner} from './components/Demo'
import Guest from './components/Guest'
import Profile from './components/Profile'
import './App.css'

function App() {
    const {profile, status, demoExpiresAt} = useAppSelector(state => state.user)
    const dispatch = useAppDispatch()

    useEffect(() => watchDemoChanges(() => dispatch(restoreSession())), [dispatch])

    useEffect(() => {
        if (!demo || demoExpiresAt === null) return
        const expire = () => dispatch(sessionExpired())
        const timer = window.setTimeout(expire, Math.max(0, demoExpiresAt - Date.now()))
        const check = () => {
            if (Date.now() >= demoExpiresAt) expire()
        }
        document.addEventListener('visibilitychange', check)
        window.addEventListener('pageshow', check)
        return () => {
            window.clearTimeout(timer)
            document.removeEventListener('visibilitychange', check)
            window.removeEventListener('pageshow', check)
        }
    }, [demoExpiresAt, dispatch])

    if (status === 'checking') {
        return <main><p role="status">Checking your session…</p></main>
    }

    if (status === 'unavailable' || status === 'rateLimited') {
        return (
            <main>
                <h1>Account unavailable</h1>
                <p role="alert">
                    {status === 'rateLimited'
                        ? 'Too many attempts. Please wait before trying again.'
                        : demo
                            ? 'The demo server may be waking up. Check your connection and retry in a minute.'
                            : 'Could not check your session. Check your connection or try again later.'}
                </p>
                <button onClick={() => dispatch(restoreSession())}>Retry</button>
            </main>
        )
    }

    return (
        <main>
            {demo && demoExpiresAt !== null && <DemoBanner expiresAt={demoExpiresAt}/>}
            <Routes key={demoExpiresAt === null ? 'new' : 'active'}>
                <Route path="/" element={profile ? <Navigate replace to="/profile"/> : <Guest/>}/>
                <Route path="/profile" element={profile ? <Profile user={profile}/> : <Navigate replace to="/"/>}/>
                <Route path="*" element={<Navigate replace to={profile ? '/profile' : '/'}/>}/>
            </Routes>
        </main>
    )
}

export default App
