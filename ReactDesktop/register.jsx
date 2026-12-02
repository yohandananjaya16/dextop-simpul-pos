import React from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { bindRegister } from './controller.js';
import keyboardIcon from './keyboard.svg';
import { BackOffice } from './back-office.jsx';

function RegisterHeader() {
  return <header className="bar">
    <div className="brand"><span className="logo">C</span><div><span id="register-name">Counter POS</span><small>REGISTER 01 · CASHIER</small></div></div>
    <div className="meta"><strong id="invoice"/><small>Shift end date · <time id="shift-end"/></small></div>
    <div className="loyalty"><label>Loyalty mobile number<input id="loyalty-number" type="tel" placeholder="07X XXX XXXX"/></label><span id="loyalty-name" aria-live="polite"/></div>
    <strong id="credit-name" hidden/>
    <div className="row window-actions"><button id="network-sync" hidden><i className="sync-dot"/>↻ <span>Disconnected</span></button><button id="open-back-office" className="back-office-button">Back office</button><button id="window-mode">Minimize</button><button id="close-register">Close</button></div>
  </header>;
}

function ItemEntry() {
  return <section className="panel">
    <div className="row"><span className="eyebrow">Item entry</span><div className="entry-modes"><button id="auto" aria-pressed="true">Auto qty</button><button id="manual" aria-pressed="false">Manual qty</button></div></div>
    <form id="entry" className="entry">
      <label>Barcode / Item code<input id="item-code" autoComplete="off" placeholder="Scan or type a code" list="item-codes"/></label>
      <datalist id="item-codes"/>
      <label>Item name<input id="item-name" readOnly placeholder="Item name appears here"/></label>
      <label>Quantity<input id="qty" type="number" min="1" max="999" step="1" defaultValue="1" readOnly/></label>
      <button className="primary">Add line</button>
    </form>
    <div className="help"><span><kbd>Tab</kbd> Next field</span><span><kbd>Shift</kbd> + <kbd>Tab</kbd> Previous field</span><span><kbd>Enter</kbd> Add item or confirm quantity</span></div>
  </section>;
}

function Invoice() {
  return <>
    <section className="panel invoice-panel">
      <div className="row"><h1>Invoice lines</h1><small id="line-count"/></div>
      <small>Use × on a line to void that item.</small>
      <div className="table"><table><thead><tr><th aria-label="Void item"/><th>Item code</th><th>Item name</th><th>Qty</th><th className="amount">Unit price</th><th className="amount">Amount</th></tr></thead><tbody id="lines"/></table></div>
    </section>
  </>;
}

function Actions() {
  return <aside className="panel actions">
    <h2>Register actions</h2><span className="eyebrow">Sale mode</span>
    <section className="total register-balance"><span className="eyebrow">Total balance</span><strong id="total">Rs. 0.00</strong></section>
    <div className="mode"><button id="returns" className="primary">Invoice</button><button id="default-mode">↺ Default</button></div>
    <small>Invoice opens item returns.</small>
    <div className="tiles" id="tiles"/>
    <div className="keyboard-actions"><button type="button" data-keyboard aria-label="Toggle on-screen keyboard"><img src={keyboardIcon} alt=""/></button><button data-keyboard>On-screen keyboard</button></div>
    <button id="checkout" className="primary full">Checkout</button>
    <p id="status" role="status"/>
  </aside>;
}

function App() {
  return <div id="app">
    <div id="back-office" hidden/>
    <div id="stage">
      <main id="launcher" className="launcher"><span>LOCAL SALES TERMINAL</span><button id="launch" className="brand"><span className="logo">C</span> Open Counter POS</button></main>
      <main id="sales" hidden>
        <RegisterHeader/>
        <div className="workspace"><div className="main"><ItemEntry/><Invoice/></div><Actions/></div>
        <footer className="register-footer"><small id="sync-state" role="status">Local mode</small><small id="backup-state" role="status" hidden/></footer>
      </main>
    </div>
    <div id="shade" hidden/>
    <dialog id="modal" aria-labelledby="modal-title"><div className="row"><h2 id="modal-title"/><button id="modal-close" aria-label="Close dialog">×</button></div><div id="modal-content" className="fields modal-content"/></dialog>
    <section id="keyboard" aria-label="On-screen keyboard" hidden><header className="row"><strong>On-screen keyboard</strong><button id="keyboard-close">Hide keyboard</button></header><div id="keys"/></section>
  </div>;
}

const root = createRoot(document.getElementById('root'));
flushSync(() => root.render(<App/>));
const lineRoot = createRoot(document.getElementById('lines'));
const tileRoot = createRoot(document.getElementById('tiles'));
const erpRoot = createRoot(document.getElementById('back-office'));
bindRegister({
  openBackOffice(onClose) {
    const host = document.getElementById('back-office');
    const stage = document.getElementById('stage');
    stage.hidden = true;
    host.hidden = false;
    erpRoot.render(<BackOffice onClose={() => {
      erpRoot.render(null);
      host.hidden = true;
      stage.hidden = false;
      onClose();
    }}/>);
  },
  renderLines(items) {
    flushSync(() => lineRoot.render(items.length ? items.map(item => <tr key={item.code}>
      <td><button className="danger" data-void={item.code} aria-label={'Void ' + item.name}>×</button></td>
      <td>{item.code}</td><td>{item.name}</td><td>{item.quantity}</td>
      <td className="amount">{item.price}</td><td className="amount">{item.amount}</td>
    </tr>) : <tr><td colSpan={6} className="muted">Scan a barcode or enter an item code to start.</td></tr>));
  },
  renderTiles(names) {
    flushSync(() => tileRoot.render(names.map((name, index) => <button key={name} data-tile={index} className={name === 'Void' ? 'danger' : undefined}>
      {name === 'POS settings' && <span aria-hidden="true">⚙ </span>}{name}
    </button>)));
  }
});
