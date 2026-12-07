class UserFacingError(ValueError):
    """An error whose message is written for the user (Spanish, says what to do).

    Training stores these messages on the project so the UI can show them. Any
    other exception is logged and replaced by a generic message, so internal
    details (paths, library errors) never reach the user.
    """
