import { todayISO, formatJP, nextAnnual, daysBetween } from '../dates.js';
import { icon } from '../icons.js';
import { isIOS, isMobile, isStandalone } from '../util.js';

// ホーム画面に追加していない時の案内(iPhoneは追加しないとデータが消えることがある)
function installNotice() {
  if (isStandalone() || !isMobile()) return '';
  if (isIOS()) {
    return `
      <div class="notice" role="note">
        ${icon('share')}
        <div>
          <p>ホーム画面に追加して使ってください。</p>
          <p class="sub">Safariの共有ボタン → 「ホーム画面に追加」。追加しないと、iPhoneではデータが消えることがあります。</p>
        </div>
      </div>`;
  }
  return `
    <div class="notice" role="note">
      ${icon('share')}
      <div>
        <p>ホーム画面に追加して使ってください。</p>
        <p class="sub">ブラウザのメニュー(︙) → 「ホーム画面に追加」または「アプリをインストール」。</p>
      </div>
    </div>`;
}

export function render(el) {
  const today = todayISO();
  // 第1版のステップ1では見本の数字を出す。ステップ3で付き合った日から計算する
  const eve = nextAnnual(12, 24, today);
  const daysToEve = daysBetween(today, eve);

  el.innerHTML = `
    ${installNotice()}
    <p class="home-date">${formatJP(today)}</p>
    <div class="daycount">
      <span class="num">100</span><span class="unit">日目</span>
    </div>
    <p class="sample-note">見本の数字です。ステップ3で付き合った日から計算します。</p>
    <ul class="facts">
      <li><span class="k">次の節目</span><span class="v">200日<small>あと100日</small></span></li>
      <li><span class="k">近い予定</span><span class="v">クリスマスイブ<small>${formatJP(eve, { withWeekday: false })}・${daysToEve === 0 ? '今日' : `あと${daysToEve}日`}</small></span></li>
    </ul>
    <section class="section">
      <h2>最近のメモ</h2>
      <div class="empty">
        <p>まだメモはありません。右下の＋から残せます。</p>
        <p class="ex">例：辛いものは少し苦手／好きな花はガーベラ</p>
      </div>
    </section>`;
}
