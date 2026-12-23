import type {FormEvent} from 'react'
import {useAccountRequest, useAppDispatch} from '../../app/hooks'
import {updateUser} from '../../features/api/accountApi'
import {setProfile} from '../../features/user/userSlice'
import type {UserProfile} from '../../utils/types'
import {readNames} from '../../utils/validation'
import NameFields from '../NameFields'
import EditorActions from './EditorActions'

interface Props {
    user: UserProfile
    close: (message?: string) => void
}

function EditProfile({user, close}: Props) {
    const dispatch = useAppDispatch()
    const {run, pending, error, clearError} = useAccountRequest()

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        void run(async () => {
            const session = await updateUser(user.login, readNames(data))
            dispatch(setProfile(session))
            close('Profile updated.')
        })
    }

    function clear(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        for (const input of event.currentTarget.querySelectorAll('input')) input.value = ''
        clearError()
    }

    return (
        <>
            <h1>Edit profile</h1>
            <form onSubmit={submit} onReset={clear} noValidate aria-busy={pending}>
                <fieldset disabled={pending}>
                    <NameFields initial={user}/>
                    {error && <p role="alert">{error}</p>}
                    <EditorActions close={close}/>
                </fieldset>
            </form>
        </>
    )
}

export default EditProfile
