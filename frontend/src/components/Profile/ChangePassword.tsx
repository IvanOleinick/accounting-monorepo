import type {FormEvent} from 'react'
import {useAccountRequest} from '../../app/hooks'
import {changePassword} from '../../features/api/accountApi'
import {passwordHint, validatePassword} from '../../utils/validation'
import EditorActions from './EditorActions'

function ChangePassword({close}: {close: (message?: string) => void}) {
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
            <form onSubmit={submit} onReset={clearError} noValidate aria-busy={pending}>
                <fieldset disabled={pending}>
                    <label>Old password:
                        <input type="password" name="oldPassword" autoComplete="current-password" required/>
                    </label>
                    <label>New password:
                        <input type="password" name="newPassword" autoComplete="new-password"
                               aria-describedby="password-hint" required/>
                    </label>
                    <small id="password-hint">{passwordHint}</small>
                    <label>Confirm password:
                        <input type="password" name="confirmPassword" autoComplete="new-password" required/>
                    </label>
                    {error && <p role="alert">{error}</p>}
                    <EditorActions close={close}/>
                </fieldset>
            </form>
        </>
    )
}

export default ChangePassword
