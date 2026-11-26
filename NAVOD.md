# Vydávání na Instagram v 19:00, co uděláš ty (asi 20 minut)

1. **GitHub účet:** pokud ho nemáš, založ ho na github.com (zdarma).
2. **Repozitář:** vpravo nahoře + → New repository, název `zapi-publisher`, **Public**, nic dalšího nezaškrtávej, Create. Odkaz mi pošli.
   Veřejný musí být, protože Instagram si obrázky stahuje z veřejné adresy. Schválené grafiky tam budou vidět pár dní před vydáním.
3. **Token od Mety:** developers.facebook.com → Moje aplikace → Vytvořit aplikaci → případ použití „Spravovat zprávy a obsah na Instagramu“ → Nastavení API s přihlášením přes Instagram → Přidat účet → přihlas @zapidesign.cz → Vygenerovat token. Token nikomu neposílej, ani mně.
4. **Uložení tokenu:** v repozitáři Settings → Secrets and variables → Actions → New repository secret. Name `IG_TOKEN`, Secret vlož token, Add secret.
5. **Zkouška:** Actions → Vydat na Instagram → Run workflow (nechej zaškrtnuté „Jen zkouška“). Nic se nevydá, jen ověříme, že to sedí.

Jak to pak běží:
- Každý den v 19:00 se vydá příspěvek, který má v plánu stav Ready a dnešní datum. Jiné se nevydají.
- Když jsou na jeden den dva, vydá se jen jeden. Druhý posuň.
- Frontu do repozitáře posílá úloha v tomhle počítači v 18:00 a zároveň v plánu označí vydané. Počítač musí být zapnutý aspoň krátce před 18:00.
- Token se každé pondělí obnovuje. Kdyby vydávání přestalo fungovat, vygeneruj nový (krok 3 a 4).
