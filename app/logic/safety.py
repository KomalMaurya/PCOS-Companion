CRISIS_WORDS = ["suicide", "suicidal", "kill myself", "end my life", "want to die", "wanna die", "self harm", "self-harm",
                "hurt myself", "no reason to live", "better off dead", "आत्महत्या", "मरना चाहती", "जान दे", "खुद को खत्म"]

SUPPORT = {
    "message": ("It sounds like things may be very hard right now. You do not have to carry this alone. "
                "Please talk to someone you trust, or call a free helpline in India: Tele-MANAS 14416 or KIRAN 1800-599-0019. "
                "If you may be in immediate danger, call 112."),
    "helplines": [{"name": "Tele-MANAS", "number": "14416"}, {"name": "KIRAN", "number": "1800-599-0019"},
                  {"name": "Emergency", "number": "112"}],
}


def needs_support(*texts: str) -> bool:
    blob = " ".join(t for t in texts if t).lower()
    return any(w in blob for w in CRISIS_WORDS)
