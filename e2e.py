import http.server, threading, functools, pathlib
from playwright.sync_api import sync_playwright
root = pathlib.Path(__file__).resolve().parent.parent
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=str(root)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
url = f'http://127.0.0.1:{srv.server_port}/'
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 360, 'height': 780}, accept_downloads=True)
    pg = ctx.new_page(); errors = []; pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.on('dialog', lambda d: d.accept('Renommée') if d.type == 'prompt' else d.accept())
    pg.goto(url + '#cours')
    pg.fill('[data-form=subject] input', 'Pétrographie'); pg.click('text=Ajouter')
    pg.fill('[data-form=chapter] input', 'Roches magmatiques'); pg.click('text=Ajouter le chapitre')
    pg.wait_for_selector('text=0 carte(s)')
    pg.click('nav >> text=Flashcards'); pg.click('text=Nouvelle carte')
    pg.fill('[name=q]', "Qu'est-ce qu'un basalte ? <b>"); pg.fill('[name=a]', 'Une roche volcanique basique.'); pg.click('text=Enregistrer')
    pg.wait_for_selector('text=nouvelle carte')
    pg.click('text=Dupliquer'); pg.wait_for_function("document.querySelectorAll('#list .box').length==2")
    pg.fill('#f-text', 'introuvable'); pg.wait_for_selector('text=Aucune carte.'); pg.fill('#f-text', '')
    pg.locator('text=Supprimer').first.click(); pg.wait_for_function("document.querySelectorAll('#list .box').length==1")
    pg.click('nav >> text=Accueil'); pg.click('text=Réviser maintenant'); pg.click('text=Afficher la réponse')
    pg.click('[data-act=rate][data-id="2"]'); pg.wait_for_selector('text=Bilan'); pg.click('text=Terminer')
    pg.select_option('[name=mode]', 'examen'); pg.click('text=Commencer'); pg.fill('#mine', 'roche'); pg.click('text=Valider')
    pg.click('[data-act=rate][data-id="0"]'); pg.wait_for_selector('text=Évaluation : À revoir'); pg.click('text=Terminer')
    pg.select_option('[name=mode]', 'maitrise'); pg.click('text=Commencer'); pg.click('text=Afficher la réponse')
    pg.click('[data-act=rate][data-id="1"]'); pg.click('text=Afficher la réponse'); pg.click('[data-act=rate][data-id="3"]'); pg.wait_for_selector('text=Bilan')
    pg.reload(); pg.click('nav >> text=Statistiques'); pg.wait_for_selector('text=Sauvegarde')
    with pg.expect_download() as d: pg.click('text=Exporter')
    f = d.value.path()
    pg.set_input_files('#import', f); pg.wait_for_selector('text=Importation réussie')
    pg.set_input_files('#import', files=[{'name': 'x.json', 'mimeType': 'application/json', 'buffer': b'{oops'}]); pg.wait_for_selector('text=pas un JSON valide')
    pg.evaluate('navigator.serviceWorker.ready'); pg.reload(); pg.wait_for_function('navigator.serviceWorker.controller')
    ctx.set_offline(True); srv.shutdown(); srv.server_close()
    pg.reload(); pg.click('nav >> text=Accueil'); pg.wait_for_selector('text=Tableau de bord')
    assert pg.locator('.big').first.inner_text() == '1'
    pg.screenshot(path=str(root / 'tests' / 'accueil.png'))
    pg.click('nav >> text=Mes cours'); pg.locator('text=Renommer').first.click(); pg.wait_for_selector('h3:has-text("Renommée")')
    pg.locator('[data-act=del-subject]').click(); pg.wait_for_selector('h3', state='detached')
    assert not errors, errors
    assert pg.evaluate('document.documentElement.scrollWidth') <= 360
    print('PARCOURS COMPLET OK')
    b.close()
