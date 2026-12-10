/**
 * Testes — supabase/functions/ler-nota/xmlNfe.ts (leitor de NF-e sem IA).
 * NF-e sintética com namespace, espaços, CDATA e entidades. O comprador (dest)
 * tem CPF, nome e endereço que NUNCA podem aparecer na saída.
 */
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { lerXmlNfe, MAX_XML } from '../supabase/functions/ler-nota/xmlNfe.ts';
import { base64ParaTexto, posNota } from '../supabase/functions/ler-nota/sanitizar.ts';

const NFE = `<?xml version="1.0" encoding="UTF-8"?>
<!-- nota de teste -->
<nfe:nfeProc xmlns:nfe="http://www.portalfiscal.inf.br/nfe" versao="4.00">
  <nfe:NFe>
    <nfe:infNFe Id="NFe35261212345678000195550010000012341000012345" versao="4.00">
      <nfe:ide>
        <nfe:cUF>35</nfe:cUF>
        <nfe:natOp>VENDA</nfe:natOp>
        <nfe:dhEmi>2026-12-09T10:31:00-03:00</nfe:dhEmi>
      </nfe:ide>
      <nfe:emit>
        <nfe:CNPJ>12345678000195</nfe:CNPJ>
        <nfe:xNome>ATACADO DOCE BOM LTDA</nfe:xNome>
        <nfe:xFant>
          Doce Bom Atacado
        </nfe:xFant>
        <nfe:enderEmit><nfe:xLgr>RUA DAS FLORES</nfe:xLgr><nfe:nro>100</nfe:nro><nfe:xMun>SAO PAULO</nfe:xMun><nfe:CEP>01310100</nfe:CEP><nfe:fone>1133334444</nfe:fone></nfe:enderEmit>
      </nfe:emit>
      <nfe:dest>
        <nfe:CPF>12345678909</nfe:CPF>
        <nfe:xNome>MARIA DA SILVA SOUZA</nfe:xNome>
        <nfe:enderDest><nfe:xLgr>AV PAULISTA</nfe:xLgr><nfe:nro>1578</nfe:nro><nfe:CEP>01310200</nfe:CEP></nfe:enderDest>
        <nfe:email>maria@exemplo.com</nfe:email>
      </nfe:dest>
      <nfe:det nItem="1">
        <nfe:prod>
          <nfe:cProd>7891000100103</nfe:cProd>
          <nfe:cEAN>7891000100103</nfe:cEAN>
          <nfe:xProd>LEITE COND MOCA 395G</nfe:xProd>
          <nfe:uCom>UN</nfe:uCom>
          <nfe:qCom>12.0000</nfe:qCom>
          <nfe:vUnCom>7.4900000000</nfe:vUnCom>
          <nfe:vProd>89.88</nfe:vProd>
        </nfe:prod>
        <nfe:imposto><nfe:vTotTrib>10.00</nfe:vTotTrib></nfe:imposto>
      </nfe:det>
      <nfe:det nItem="2">
        <nfe:prod>
          <nfe:xProd><![CDATA[ACUCAR REF UNIAO 1KG]]></nfe:xProd>
          <nfe:uCom>KG</nfe:uCom>
          <nfe:qCom>5.0000</nfe:qCom>
          <nfe:vUnCom>4.79</nfe:vUnCom>
          <nfe:vProd>23.95</nfe:vProd>
        </nfe:prod>
      </nfe:det>
      <nfe:det nItem="3">
        <nfe:prod>
          <nfe:xProd>CHOC PO 50% CACAU &amp; CIA 200G</nfe:xProd>
          <nfe:uCom>PCT</nfe:uCom>
          <nfe:qCom>2</nfe:qCom>
          <nfe:vUnCom>15.50</nfe:vUnCom>
          <nfe:vProd>31.00</nfe:vProd>
        </nfe:prod>
      </nfe:det>
      <nfe:total><nfe:ICMSTot><nfe:vNF>144.83</nfe:vNF></nfe:ICMSTot></nfe:total>
      <nfe:pag><nfe:detPag><nfe:tPag>01</nfe:tPag><nfe:vPag>144.83</nfe:vPag></nfe:detPag></nfe:pag>
    </nfe:infNFe>
  </nfe:NFe>
</nfe:nfeProc>`;

test('lê itens, fornecedor (nome fantasia) e data da NF-e com namespace', () => {
  const n = lerXmlNfe(NFE);
  assert.ok(n);
  assert.equal(n.fornecedor, 'Doce Bom Atacado');
  assert.equal(n.data, '2026-12-09');
  assert.equal(n.itens.length, 3);
  assert.deepEqual(n.itens[0], { descricao: 'LEITE COND MOCA 395G', quantidade: 12, unidade: 'UN', valor_total: 89.88, valor_unitario: 7.49 });
  assert.deepEqual(n.itens[1], { descricao: 'ACUCAR REF UNIAO 1KG', quantidade: 5, unidade: 'KG', valor_total: 23.95, valor_unitario: 4.79 });
  assert.equal(n.itens[2].descricao, 'CHOC PO 50% CACAU & CIA 200G');
  assert.equal(n.itens[2].quantidade, 2);
});

test('nada do comprador (dest), endereço, CNPJ ou telefone aparece na saída', () => {
  for (const saida of [lerXmlNfe(NFE), posNota(lerXmlNfe(NFE))]) {
    const s = JSON.stringify(saida);
    for (const proibido of ['12345678909', '123.456.789-09', 'MARIA', 'SOUZA', 'PAULISTA', 'FLORES', '01310', 'maria@', '12345678000195', '1133334444', '7891000100103', 'NFe3526']) {
      assert.ok(!s.includes(proibido), `vazou ${proibido}`);
    }
  }
});

test('sem prefixo, sem envelope nfeProc, com dEmi e só xNome', () => {
  const xml = `<NFe xmlns="http://www.portalfiscal.inf.br/nfe"><infNFe versao="3.10"><ide><dEmi>2026-11-30</dEmi></ide>
    <emit><CNPJ>11222333000181</CNPJ><xNome>MERCADO BOM PRECO LTDA</xNome></emit>
    <det nItem="1"><prod><xProd>OLEO SOJA 900ML</xProd><uCom>UN</uCom><qCom>3.0000</qCom><vUnCom>6.99</vUnCom><vProd>20.97</vProd></prod></det>
  </infNFe></NFe>`;
  const n = lerXmlNfe(xml);
  assert.equal(n.fornecedor, 'MERCADO BOM PRECO LTDA');
  assert.equal(n.data, '2026-11-30');
  assert.equal(n.itens[0].descricao, 'OLEO SOJA 900ML');
  assert.equal(n.itens[0].valor_total, 20.97);
});

test('emitente pessoa física: só nome fantasia, nunca o nome da pessoa', () => {
  const base = (fant) => `<infNFe><emit><CPF>98765432100</CPF><xNome>JOAO PEREIRA</xNome>${fant}</emit>
    <det nItem="1"><prod><xProd>OVOS BRANCOS DZ</xProd><uCom>DZ</uCom><qCom>10</qCom><vUnCom>9.00</vUnCom><vProd>90.00</vProd></prod></det></infNFe>`;
  assert.equal(lerXmlNfe(base('')).fornecedor, null);
  assert.equal(lerXmlNfe(base('<xFant>Granja Feliz</xFant>')).fornecedor, 'Granja Feliz');
  assert.ok(!JSON.stringify(lerXmlNfe(base(''))).includes('JOAO'));
});

test('sem vUnCom calcula pelo total; item inválido é pulado', () => {
  const xml = `<infNFe><det nItem="1"><prod><xProd>FARINHA TRIGO 5KG</xProd><uCom>UN</uCom><qCom>2</qCom><vProd>50.00</vProd></prod></det>
    <det nItem="2"><prod><xProd>SEM QUANTIDADE</xProd><uCom>UN</uCom><vProd>10.00</vProd></prod></det></infNFe>`;
  const n = lerXmlNfe(xml);
  assert.equal(n.itens.length, 1);
  assert.equal(n.itens[0].valor_unitario, 25);
  assert.equal(n.fornecedor, null);
  assert.equal(n.data, null);
});

test('XML que não é NF-e ou NF-e sem itens → null', () => {
  assert.equal(lerXmlNfe('<html><body>oi</body></html>'), null);
  assert.equal(lerXmlNfe('<infNFe><emit><xNome>X</xNome></emit></infNFe>'), null);
  assert.equal(lerXmlNfe(''), null);
  assert.equal(lerXmlNfe('não é xml'), null);
});

test('base64ParaTexto decodifica UTF-8 e ISO-8859-1 declarado', () => {
  const utf8 = Buffer.from('<?xml version="1.0" encoding="UTF-8"?><a>AÇÚCAR</a>', 'utf8').toString('base64');
  assert.match(base64ParaTexto(utf8), /AÇÚCAR/);
  const latin = Buffer.from('<?xml version="1.0" encoding="ISO-8859-1"?><a>AÇÚCAR</a>', 'latin1').toString('base64');
  assert.match(base64ParaTexto(latin), /AÇÚCAR/);
  const n = lerXmlNfe(base64ParaTexto(Buffer.from(NFE, 'utf8').toString('base64')));
  assert.equal(n.itens.length, 3);
});

test('limite de 150 itens', () => {
  const det = (i) => `<det nItem="${i}"><prod><xProd>ITEM ${i}</xProd><uCom>UN</uCom><qCom>1</qCom><vUnCom>1</vUnCom><vProd>1</vProd></prod></det>`;
  const xml = `<infNFe>${Array.from({ length: 200 }, (_, i) => det(i + 1)).join('')}</infNFe>`;
  assert.equal(lerXmlNfe(xml).itens.length, 150);
});

test('XML acima de MAX_XML é recusado', () => {
  const det = '<det nItem="1"><prod><xProd>ITEM</xProd><uCom>UN</uCom><qCom>1</qCom><vUnCom>1</vUnCom><vProd>1</vProd></prod></det>';
  const xml = `<infNFe>${det}${' '.repeat(MAX_XML)}</infNFe>`;
  assert.equal(lerXmlNfe(xml), null);
});

test('tempo linear com entrada maliciosa (tags sem fechamento, comentários abertos)', () => {
  const casos = [
    '<infNFe>' + '<det nItem="1"><prod>'.repeat(50000),
    '<infNFe>' + '<!--'.repeat(200000),
    '<infNFe>' + '<![CDATA['.repeat(100000),
    '<infNFe><det>' + '</de'.repeat(200000) + '</infNFe>',
    '<infNFe>' + '<det/>'.repeat(200000) + '</infNFe>',
  ];
  for (const xml of casos) {
    assert.ok(xml.length <= MAX_XML);
    const t0 = Date.now();
    lerXmlNfe(xml);
    assert.ok(Date.now() - t0 < 1500, `demorou ${Date.now() - t0} ms`);
  }
});

test('tag vazia <xFant/> e <detPag> não confundem o leitor', () => {
  const xml = `<infNFe><emit><CNPJ>1</CNPJ><xNome>LOJA X LTDA</xNome><xFant/></emit>
    <det nItem="1"><prod><xProd>FERMENTO 100G</xProd><uCom>UN</uCom><qCom>1</qCom><vUnCom>3.5</vUnCom><vProd>3.50</vProd></prod></det>
    <pag><detPag><vPag>3.50</vPag></detPag></pag></infNFe>`;
  const n = lerXmlNfe(xml);
  assert.equal(n.fornecedor, 'LOJA X LTDA');
  assert.equal(n.itens.length, 1);
});
