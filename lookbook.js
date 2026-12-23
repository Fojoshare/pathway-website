// A private preview. Never mix sample products with a shopper's real list.
const sample = document.querySelector('.sample');
const buttons = [...sample.querySelectorAll('.choices button')];
const heart = sample.querySelector('.favorite-button');
const photo = sample.querySelector('.photo');
const chosen = new Set();
let current = 0;
function show(i) {
  current = i;
  const name = buttons[i].getAttribute('aria-label');
  const saved = chosen.has(i);
  buttons.forEach((button, n) => button.setAttribute('aria-pressed', n === i));
  photo.style.backgroundPosition = getComputedStyle(buttons[i]).backgroundPosition;
  photo.setAttribute('aria-label', name);
  sample.querySelector('h2').textContent = name;
  sample.querySelector('.label span').textContent = '0' + (i + 1);
  heart.textContent = saved ? '♥' : '♡';
  heart.setAttribute('aria-label', 'Save sample ' + name);
  heart.setAttribute('aria-pressed', saved);
  sample.querySelector('p').textContent = saved ? 'Saved in this demo only' : 'Try the heart to save a sample';
}
heart.hidden = sample.querySelector('.choices').hidden = false;
buttons.forEach((button, i) => button.onclick = () => show(i));
heart.onclick = () => {
  if (chosen.has(current)) chosen.delete(current);
  else chosen.add(current);
  show(current);
};
show(0);
