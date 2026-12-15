document.getElementById('enquiry').addEventListener('submit', function (e) {
  e.preventDefault();
  var f = new FormData(this), lines = [];
  [['Name','name'],['Company','company'],['Email','email'],['Country','country'],['Quantity','quantity'],['Destination port','port'],['Message','message']].forEach(function (p) {
    var v = (f.get(p[1]) || '').toString().trim(); if (v) lines.push(p[0] + ': ' + v);
  });
  var subject = 'Sample / quote request' + (f.get('company') ? ' - ' + f.get('company') : '');
  window.location.href = 'mailto:export@seyonsubstrates.com?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(lines.join('\n'));
});
