function EditorActions({close}: {close: () => void}) {
    return (
        <>
            <div className="actions">
                <button type="submit">Save and Close</button>
                <button type="reset" className="secondary">Clear</button>
            </div>
            <button type="button" className="link" onClick={() => close()}>Close without Save</button>
        </>
    )
}

export default EditorActions
