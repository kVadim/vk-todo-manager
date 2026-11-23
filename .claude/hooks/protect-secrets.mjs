let raw = '';
process.stdin.on('data', (chunk) => (raw += chunk));
process.stdin.on('end', () => {
  const input = JSON.parse(raw || '{}');
  const { file_path = '', path = '', command = '' } = input.tool_input ?? {};
  const secretFile = /(^|[\s"'\/\\=])\.env(?!\.example)\b/;

  if ([file_path, path, command].some((value) => secretFile.test(value))) {
    console.error('Access to .env files is blocked. Use .env.example.');
    process.exit(2);
  }
});
