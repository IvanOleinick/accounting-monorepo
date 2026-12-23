import {demo} from '../features/demo'
import type {UserData} from '../utils/types'

function NameFields({initial}: {initial?: UserData}) {
    return (
        <>
            <label>First name:
                <input name="firstName" autoComplete={demo ? 'off' : 'given-name'} defaultValue={initial?.firstName} required/>
            </label>
            <label>Last name:
                <input name="lastName" autoComplete={demo ? 'off' : 'family-name'} defaultValue={initial?.lastName} required/>
            </label>
        </>
    )
}

export default NameFields
