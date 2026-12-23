import type {UserData} from '../utils/types'

function NameFields({initial}: {initial?: UserData}) {
    return (
        <>
            <label>First name:
                <input name="firstName" autoComplete="given-name" defaultValue={initial?.firstName} required/>
            </label>
            <label>Last name:
                <input name="lastName" autoComplete="family-name" defaultValue={initial?.lastName} required/>
            </label>
        </>
    )
}

export default NameFields
