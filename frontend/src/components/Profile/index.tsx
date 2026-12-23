import {useState} from 'react'
import {useAccountRequest, useAppDispatch} from '../../app/hooks'
import {demo} from '../../features/demo'
import {EndDemo} from '../Demo'
import {logout} from '../../features/api/accountApi'
import {signedOut} from '../../features/user/userSlice'
import type {UserProfile} from '../../utils/types'
import EditProfile from './EditProfile'
import ChangePassword from './ChangePassword'

function Profile({user}: {user: UserProfile}) {
    const [mode, setMode] = useState<'view' | 'edit' | 'password'>('view')
    const [notice, setNotice] = useState('')
    const dispatch = useAppDispatch()
    const {run, pending, error, clearError} = useAccountRequest()

    function close(message = '') {
        setNotice(message)
        clearError()
        setMode('view')
    }

    function signOut() {
        setNotice('')
        void run(async () => {
            await logout()
            dispatch(signedOut())
        })
    }

    if (mode === 'edit') return <EditProfile user={user} close={close}/>
    if (mode === 'password') return <ChangePassword close={close}/>

    return (
        <>
            <h1>Your profile</h1>
            <div className="profile">
                <p><strong>First name:</strong> {user.firstName}</p>
                <p><strong>Last name:</strong> {user.lastName}</p>
                <p><strong>Login:</strong> {user.login}</p>
                <p><strong>Roles:</strong> {user.roles.join(', ') || 'None'}</p>
            </div>
            {notice && <p role="status">{notice}</p>}
            {error && <p role="alert">{!demo && 'Could not confirm logout. '}{error}</p>}
            <div className="actions" aria-busy={pending}>
                <button disabled={pending} onClick={() => setMode('edit')}>Edit profile</button>
                <button className="secondary" disabled={pending} onClick={() => setMode('password')}>
                    Change password
                </button>
            </div>
            <button className="link" disabled={pending} onClick={signOut}>Logout</button>
            {demo && <EndDemo pending={pending} run={run}/>}
        </>
    )
}

export default Profile
