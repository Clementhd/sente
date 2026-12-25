"""Donne un nouveau numéro de version à sw.js d'après le contenu des fichiers. À lancer avant chaque envoi :
sans lui, les téléphones gardent l'ancienne version. Avec --verifier, dit seulement si c'est à jour."""
import hashlib, os, re, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); P = os.path.join(R, 'sw.js'); s = open(P, encoding='utf8').read()
files = ['index.html' if f == './' else f for f in re.findall(r"'([^']+)'", re.search(r'FILES = \[(.*?), \.\.\.', s)[1])] + ['js/%s.js' % f for f in re.findall(r"'(\w+)'", re.search(r"\.\.\.\[(.*?)\]", s)[1])]
h = hashlib.sha256(b''.join(open(os.path.join(R, f), 'rb').read() for f in files) + re.sub(r"APP = '[^']+'", '', s).encode()).hexdigest()[:10]
new = re.sub(r"APP = '[^']+'", f"APP = 'sente-{h}'", s, count=1)
if '--verifier' in sys.argv: sys.exit(0 if new == s else 'sw.js n\'est pas à jour : lance python3 outils/version.py')
open(P, 'w', encoding='utf8').write(new); print(h, len(files), 'fichiers')
