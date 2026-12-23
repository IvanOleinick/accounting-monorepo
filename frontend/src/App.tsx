import {Navigate, Route, Routes} from 'react-router'
import {useAppDispatch, useAppSelector} from './app/hooks'
import {restoreSession} from './features/user/userSlice'
import Guest from './components/Guest'
import Profile from './components/Profile'
import './App.css'

function App() {
    const {profile, status} = useAppSelector(state => state.user)
    const dispatch = useAppDispatch()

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
                        : 'Could not check your session. Check your connection or try again later.'}
                </p>
                <button onClick={() => dispatch(restoreSession())}>Retry</button>
            </main>
        )
    }

    return (
        <main>
            <Routes>
                <Route path="/" element={profile ? <Navigate replace to="/profile"/> : <Guest/>}/>
                <Route path="/profile" element={profile ? <Profile user={profile}/> : <Navigate replace to="/"/>}/>
                <Route path="*" element={<Navigate replace to={profile ? '/profile' : '/'}/>}/>
            </Routes>
        </main>
    )
}

export default App
