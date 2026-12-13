(() => {
  const $ = id => document.getElementById(id);
  const BN = ('শূন্য এক দুই তিন চার পাঁচ ছয় সাত আট নয় দশ এগারো বারো তেরো চৌদ্দ পনেরো ষোলো সতেরো আঠারো উনিশ ' +
    'বিশ একুশ বাইশ তেইশ চব্বিশ পঁচিশ ছাব্বিশ সাতাশ আটাশ ঊনত্রিশ ত্রিশ একত্রিশ বত্রিশ তেত্রিশ চৌত্রিশ পঁয়ত্রিশ ছত্রিশ সাঁইত্রিশ আটত্রিশ ঊনচল্লিশ ' +
    'চল্লিশ একচল্লিশ বিয়াল্লিশ তেতাল্লিশ চুয়াল্লিশ পঁয়তাল্লিশ ছেচল্লিশ সাতচল্লিশ আটচল্লিশ ঊনপঞ্চাশ পঞ্চাশ একান্ন বায়ান্ন তিপ্পান্ন চুয়ান্ন পঞ্চান্ন ছাপ্পান্ন সাতান্ন আটান্ন ঊনষাট ' +
    'ষাট একষট্টি বাষট্টি তেষট্টি চৌষট্টি পঁয়ষট্টি ছেষট্টি সাতষট্টি আটষট্টি ঊনসত্তর সত্তর একাত্তর বাহাত্তর তিয়াত্তর চুয়াত্তর পঁচাত্তর ছিয়াত্তর সাতাত্তর আটাত্তর ঊনআশি ' +
    'আশি একাশি বিরাশি তিরাশি চুরাশি পঁচাশি ছিয়াশি সাতাশি আটাশি ঊননব্বই নব্বই একানব্বই বিরানব্বই তিরানব্বই চুরানব্বই পঁচানব্বই ছিয়ানব্বই সাতানব্বই আটানব্বই নিরানব্বই').split(' ');
  const ONES = 'Zero One Two Three Four Five Six Seven Eight Nine Ten Eleven Twelve Thirteen Fourteen Fifteen Sixteen Seventeen Eighteen Nineteen'.split(' ');
  const TENS = ' . Twenty Thirty Forty Fifty Sixty Seventy Eighty Ninety'.trim().split(' ');
  const en99 = n => n < 20 ? ONES[n] : TENS[Math.floor(n / 10) - 1] + (n % 10 ? ' ' + ONES[n % 10] : '');

  // South Asian grouping: crore, lakh, thousand, hundred.
  function say(n, two, names) {
    const parts = [];
    if (n >= 10000000) parts.push(say(Math.floor(n / 10000000), two, names), names.crore);
    const lakh = Math.floor(n / 100000) % 100, thousand = Math.floor(n / 1000) % 100;
    const hundred = Math.floor(n / 100) % 10, rest = n % 100;
    if (lakh) parts.push(two(lakh), names.lakh);
    if (thousand) parts.push(two(thousand), names.thousand);
    if (hundred) parts.push(names.hundred(hundred));
    if (rest) parts.push(two(rest));
    return parts.join(' ') || two(0);
  }
  const bangla = n => say(n, i => BN[i], { crore: 'কোটি', lakh: 'লাখ', thousand: 'হাজার', hundred: h => BN[h] + 'শ' });
  const english = n => say(n, en99, { crore: 'Crore', lakh: 'Lakh', thousand: 'Thousand', hundred: h => ONES[h] + ' Hundred' });

  $('tAmount').oninput = () => {
    // Bangla digits, commas and spaces are accepted.
    const text = $('tAmount').value.replace(/[০-৯]/g, d => '০১২৩৪৫৬৭৮৯'.indexOf(d)).replace(/[,\s]/g, '');
    const m = text.match(/^(\d{0,13})(?:\.(\d{0,2}))?$/);
    const ok = m && (m[1] || m[2]);
    $('tMsg').textContent = text && !ok ? 'Write an amount like 125000.50 (up to 13 digits and 2 decimals).' : '';
    $('tBn').textContent = $('tEn').textContent = '';
    $('tNumber').textContent = '0';
    if (!ok) return;
    const taka = Number(m[1] || 0), poisha = Number((m[2] || '').padEnd(2, '0'));
    $('tNumber').textContent = taka.toLocaleString('en-IN') + (poisha ? '.' + String(poisha).padStart(2, '0') : '');
    const bn = [], en = [];
    if (taka || !poisha) { bn.push(bangla(taka) + ' টাকা'); en.push('Taka ' + english(taka)); }
    if (poisha) { bn.push(BN[poisha] + ' পয়সা'); en.push((taka ? 'and ' : '') + en99(poisha) + ' Poisha'); }
    $('tBn').textContent = bn.join(' ') + ' মাত্র';
    $('tEn').textContent = en.join(' ') + ' Only';
  };

  for (const button of document.querySelectorAll('[data-copy]')) {
    button.onclick = async () => {
      const text = $(button.dataset.copy).textContent;
      if (!text) return;
      try {
        await navigator.clipboard.writeText(text);
        $('tMsg').textContent = 'Copied.';
      } catch (e) {
        getSelection().selectAllChildren($(button.dataset.copy));
        $('tMsg').textContent = 'Press Ctrl+C to copy.';
      }
    };
  }
})();
