const form = document.getElementById('create-game-form');
const result = document.getElementById('created-code');

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  button.textContent = 'Vytvářím…';
  try {
    const response = await fetch('/api/games', {
      method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({region: document.getElementById('region').value, rounds: document.getElementById('rounds').value})
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Hru se nepodařilo vytvořit.');
    result.classList.remove('hidden');
    result.innerHTML = `<p class="eyebrow">KÓD PRO ŽÁKY</p><strong class="share-code">${data.code}</strong><p class="muted">${data.region} · ${data.rounds} kol</p><button class="secondary-btn" id="copy-code">Kopírovat kód</button><p class="tiny-note">Žáci otevřou stejnou adresu aplikace, zadají tento kód a své jméno.</p>`;
    document.getElementById('copy-code').addEventListener('click', async () => {
      await navigator.clipboard.writeText(data.code);
      document.getElementById('copy-code').textContent = 'Zkopírováno ✓';
    });
  } catch (error) {
    result.classList.remove('hidden');
    result.textContent = error.message;
  } finally {
    button.disabled = false;
    button.textContent = 'Vytvořit kód hry';
  }
});
