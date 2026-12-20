from app.services.ast_parser import parse_python_file


def test_extracts_function_with_correct_line_range(sample_repo):
    blocks = parse_python_file(str(sample_repo / "auth.py"), "auth.py")
    login = next(b for b in blocks if b.name == "login")

    assert login.kind == "function"
    assert "def login" in login.source
    assert login.start_line < login.end_line
    assert login.docstring == "Logs a user in."


def test_class_keeps_its_methods_inside_one_block(sample_repo):
    blocks = parse_python_file(str(sample_repo / "auth.py"), "auth.py")
    user_manager = next(b for b in blocks if b.name == "UserManager")

    assert user_manager.kind == "class"
    assert "create_user" in user_manager.source  # method stayed inside, wasn't split out


def test_syntax_error_returns_empty_list_instead_of_raising(sample_repo):
    blocks = parse_python_file(str(sample_repo / "broken.py"), "broken.py")
    assert blocks == []


def test_unreadable_file_returns_empty_list_instead_of_raising(tmp_path):
    missing_file = tmp_path / "does_not_exist.py"
    blocks = parse_python_file(str(missing_file), "does_not_exist.py")
    assert blocks == []


def test_non_python_extension_is_not_routed_here():
    # parse_file (not parse_python_file) is the entry point that checks
    # extension and skips non-Python files — covered in test_chunker.py's
    # doc-vs-code tests, since that's where the fallback behavior matters.
    pass
