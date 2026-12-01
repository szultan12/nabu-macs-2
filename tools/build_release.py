"""Build local-only release assets; never installs or publishes anything."""
from pathlib import Path
import hashlib
import json
import re
import zipfile

ROOT = Path(__file__).resolve().parents[1]
EXCLUDED = {
    'www/models/nabu-original.glb',
    'www/models/nabu-animated.glb',
    'www/models/tripo-new.glb',
    'VOICE_DIALOGUE.hu.md',
    'VOICE_SCOPE_FINDINGS.hu.md',
}
RELATIVE_IMPORT = re.compile(r"""(?P<prefix>\bfrom\s*|\bimport\s*(?:\(\s*)?)(?P<quote>["'])(?P<path>\.[^"']+)(?P=quote)""")


def versioned_javascript(data: bytes, version: str) -> bytes:
    """Keep every local module on the release's cache key, including static imports."""
    source = data.decode('utf-8')

    def replace(match):
        path = match.group('path')
        if re.search(r'(?:\?|&)v=', path):
            raise ValueError(f'Hard-coded module version in {path}')
        separator = '&' if '?' in path else '?'
        return f"{match.group('prefix')}{match.group('quote')}{path}{separator}v={version}{match.group('quote')}"

    return RELATIVE_IMPORT.sub(replace, source).encode('utf-8')

def build(destination=None):
    destination = destination or ROOT / 'dist'
    destination.mkdir(parents=True, exist_ok=True)
    source = ROOT / 'custom_components' / 'nabu_macs'
    version = json.loads((source / 'manifest.json').read_text(encoding='utf-8'))['version']
    archive = destination / 'nabu_macs.zip'
    with zipfile.ZipFile(archive, 'w', compression=zipfile.ZIP_DEFLATED) as output:
        for path in sorted(source.rglob('*')):
            relative = path.relative_to(source).as_posix()
            if not path.is_file() or relative in EXCLUDED or '__pycache__' in path.parts or path.suffix == '.pyc':
                continue
            info = zipfile.ZipInfo(relative, (2026, 12, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            data = path.read_bytes()
            if path.suffix == '.js':
                data = versioned_javascript(data, version)
            output.writestr(info, data)
        for name in ('LICENSE', 'NOTICE.md', 'LICENSE.upstream'):
            if name in output.namelist():
                continue
            info = zipfile.ZipInfo(name, (2026, 12, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            output.writestr(info, (ROOT / name).read_bytes())
    digest = hashlib.sha256(archive.read_bytes()).hexdigest()
    (destination / 'SHA256SUMS.txt').write_text(f'{digest}  {archive.name}\n', encoding='utf-8')
    return archive

if __name__ == '__main__':
    print(build())
