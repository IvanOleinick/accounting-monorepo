import type {FormEvent} from 'react'
import {demo, sample} from '../../features/demo'
import {SampleDetails} from '../Demo'
import {useAccountRequest, useAppSelector} from '../../app/hooks'
import {changePassword} from '../../features/api/accountApi'
import {passwordHint, validatePassword} from '../../utils/validation'
import EditorActions from './EditorActions'

function ChangePassword({close}: {close: (message?: string) => void}) {
    const login = useAppSelector(state => state.user.profile?.login)
    const {run, pending, error, clearError} = useAccountRequest()

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        void run(async () => {
            const oldPassword = String(data.get('oldPassword') ?? '')
            const newPassword = String(data.get('newPassword') ?? '')
            if (!oldPassword) throw new Error('Enter your old password.')
            if (newPassword !== data.get('confirmPassword')) throw new Error('Passwords do not match.')
            if (oldPassword === newPassword) throw new Error('Choose a password different from your old password.')
            validatePassword(newPassword)
            await changePassword(oldPassword, newPassword)
            close('Password changed.')
        })
    }

    return (
        <>
            <h1>Change password</h1>
            {demo && login === sample.login && <SampleDetails/>}
            <form autoComplete={demo ? 'off' : undefined} onSubmit={submit} onReset={clearError} noValidate aria-busy={pending}>
                <fieldset disabled={pending}>
                    <label>Old password:
                        <input type="password" name="oldPassword" autoComplete={demo ? 'off' : 'current-password'} required/>
                    </label>
                    <label>New password:
                        <input type="password" name="newPassword" autoComplete={demo ? 'off' : 'new-password'}
                               aria-describedby="password-hint" required/>
                    </label>
                    <small id="password-hint">{passwordHint}</small>
                    <label>Confirm password:
                        <input type="password" name="confirmPassword" autoComplete={demo ? 'off' : 'new-password'} required/>
                    </label>
                    {error && <p role="alert">{error}</p>}
                    <EditorActions close={close}/>
                </fieldset>
            </form>
        </>
    )
}

export default ChangePassword
