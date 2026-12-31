// Mapa de nombres de estilo de Lexilla/NotepadNext -> rol semántico de NextPad.
// Fuente base: RoleMap.cpp del fork Qt; ampliado hasta cubrir todos los estilos
// de los 88 lenguajes. El extractor falla si un estilo no tiene rol.

export const ROLES = [
  'default',
  'keyword',
  'type',
  'builtin',
  'function',
  'variable',
  'parameter',
  'constant',
  'number',
  'string',
  'stringEscape',
  'character',
  'regex',
  'verbatim',
  'operator',
  'punctuation',
  'comment',
  'commentDoc',
  'preprocessor',
  'annotation',
  'decorator',
  'tag',
  'attribute',
  'value',
  'property',
  'namespace',
  'error',
  'invalid',
  'link',
  'heading',
  'diffAdded',
  'diffRemoved',
  'diffChanged',
  'diffHeader',
  'markupBold',
  'markupItalic',
  'markupStrike',
  'markupCode',
  'markupQuote',
  'markupList',
];

const EXACT = {
  default: 'default', text: 'default', whitespace: 'default', identifier: 'default',
  'white space': 'default', 'any other text': 'default', 'default style': 'default',
  'default text style': 'default', 'default comment': 'comment', 'continuation': 'default',
  'division between label and opcode': 'default', 'division between opcode and operands': 'default',
  'division of operands': 'default', 'divsion of leading whitespace in line': 'default',
  'simple string': 'string', simplestring: 'string',

  preprocessor: 'preprocessor', preproc: 'preprocessor', 'preprocessor directive': 'preprocessor',
  'preprocessor inline': 'preprocessor', preprocessor2: 'preprocessor', preproc_definitions: 'preprocessor',
  'if def define': 'preprocessor', ifdef: 'preprocessor', ifdefine: 'preprocessor', whiledef: 'preprocessor',
  '#ifdef doc and #endif': 'preprocessor', '#ifdef': 'preprocessor', '#endif': 'preprocessor',

  'instruction word': 'keyword', keyword: 'keyword', keywords: 'keyword', 'keywords 1': 'keyword',
  'keywords 2': 'keyword', 'keywords 3': 'keyword', 'keywords 4': 'keyword', 'keywords 5': 'keyword',
  'keywords 6': 'keyword', 'keywords 7': 'keyword', keywords2: 'keyword', keywords3: 'keyword',
  keyword1: 'keyword', keword1: 'keyword', keword2: 'keyword', keword3: 'keyword', keword4: 'keyword',
  keword5: 'keyword', keword6: 'keyword', 'keyword 4': 'keyword', 'keyword 5': 'keyword', 'keyword 6': 'keyword',
  'keyword 7': 'keyword', 'keyword (all)': 'keyword', 'keyword (datatypes)': 'type',
  'keyword (test functions)': 'builtin', 'keyword pascal': 'keyword', 'keyword user': 'user keyword',
  important: 'keyword', directive: 'keyword', document: 'keyword', ldkeyword: 'keyword',
  'reserved words': 'keyword', 'user keywords': 'keyword', 'language native keyword or reserved word': 'keyword',
  'user defined': 'builtin', 'user define': 'builtin', user: 'builtin', 'user keyword': 'keyword',
  'base word': 'keyword', preword1: 'keyword', preword2: 'keyword', 'kws end': 'keyword',
  'section keywords': 'keyword', 'control': 'keyword', 'modifier': 'keyword', 'modificators': 'keyword',
  'qualifier': 'type', 'declaration': 'keyword', 'keyword (datatypes) ': 'type',

  'window instruction': 'builtin', builtins: 'builtin', builtin: 'builtin', func1: 'builtin',
  func2: 'builtin', func3: 'builtin', user1: 'builtin', macro: 'builtin', defname: 'builtin',
  'def name': 'function', 'std function': 'builtin', 'std package': 'namespace', 'std type': 'type',
  'std operator': 'operator', 'dll functions': 'builtin', 'built-in functions': 'builtin',
  'builin func & type': 'builtin', 'built-in functions': 'builtin', 'special selector': 'builtin',
  function1: 'function', function2: 'function', function: 'function', functions: 'function',
  'function word': 'function', 'function word2': 'function', 'function name': 'function',
  'function or method name definition': 'function', 'function definitions': 'function',
  'function comment': 'commentDoc', event: 'keyword', cmdlet: 'builtin', 'static built-in object': 'builtin',
  'predefined attributes': 'attribute', 'predefined constant': 'constant', 'predefined variable': 'variable',
  'hidden symbol': 'default', 'highlighted identifiers': 'default',

  'type word': 'type', classname: 'type', 'class name': 'type', 'class name definition': 'type',
  type: 'type', types: 'type', 'class var': 'variable', 'complex variable': 'variable',
  'environment variable': 'variable', 'global': 'variable', 'global variable': 'variable',
  'instance': 'variable', 'instance var': 'variable', 'local': 'variable', 'static': 'keyword',
  'server-global variable (prefixed by $)': 'variable', 'string var': 'string', 'string variable': 'string',
  param: 'parameter', parameter: 'parameter', 'argument': 'parameter', parm: 'parameter', 'value name': 'property',

  constant: 'constant', 'constant literal': 'constant', 'predefined constant': 'constant',
  number: 'number', numeric: 'number', hexnumber: 'number', 'hex number': 'number',
  'hexadecimal number': 'number', hex: 'number', binnumber: 'number', binary: 'number',
  'binary ( 16#{1A803F59} )': 'number', money: 'number', date: 'constant', time: 'constant',
  'date { 17-feb-2004 1/3/99 }': 'constant', 'time { 12:30 11:22:59 01:59:59.123 }': 'constant',
  bool: 'constant', boolean: 'constant', nil: 'constant', atom: 'constant', 'atom quoted': 'constant',
  'scalar': 'constant', 'self': 'variable', 'super': 'keyword', 'special': 'annotation',

  string: 'string', string2: 'string', stringeol: 'string', triple: 'string', tripledouble: 'string',
  doublestring: 'string', singlestring: 'string', value: 'string', 'regular string': 'string',
  'raw string': 'string', 'byte string': 'string', 'raw byte string': 'string', 'f string': 'string',
  'f triple': 'string', 'f tripledouble': 'string', cdata: 'string', sgml_doublestring: 'string',
  sgml_singlestring: 'string', 'here string': 'string', 'here q': 'string', 'here delim': 'string',
  'here character': 'character', 'in quote': 'string', 'longquote': 'string', 'backticks': 'string',
  'code': 'string', code2: 'string', codeblock: 'string', 'string q': 'string', 'string b': 'string',
  'string d': 'string', 'string l': 'string', 'string r': 'string', 'string double': 'string',
  'string single': 'string', 'double quote string': 'string', 'double quoted string': 'string',
  'single quoted string': 'string', 'string double quote': 'string', 'string double quotes': 'string',
  'string single quotes': 'string', 'string left quote': 'string', 'string right quote': 'string',
  'string multiline': 'string', 'string raw': 'string', stringraw: 'string', 'literalstring': 'string',
  'literal': 'constant', 'verbatim': 'verbatim', 'string verbatim': 'verbatim',
  'string verbatim eol': 'verbatim', 'string verbatim special': 'stringEscape', 'string escape': 'stringEscape',
  'escapechar': 'stringEscape', 'escaped characters in strings': 'stringEscape',
  'character escape error': 'error', 'string escape error': 'error',
  'bad string char': 'error', 'end of line where string is not closed': 'error',
  'string eol nc': 'error', 'string eol open': 'error', 'string with braces': 'string',
  'string with quotes': 'string', 'string with three double quotes': 'string',
  'triple quotes': 'string', 'triple double quotes': 'string', 'double quotes': 'string',
  'single quotes': 'string', 'special char': 'stringEscape', 'hex string': 'string',
  'regex': 'regex', 'verbose regex': 'regex', 'verbose regex comment': 'comment', 'regsubst': 'regex',

  character: 'character', 'byte character': 'character', 'f character': 'character', char: 'character',
  characters: 'character', 'special char': 'stringEscape',

  'escape sequence': 'stringEscape', escapesequence: 'stringEscape', entity: 'stringEscape',

  operator: 'operator', 'q operator': 'operator', operator2: 'operator', operators: 'operator',
  'operators (delimiters)': 'operator', operator_string: 'string', 'assign': 'operator',
  assignment: 'operator', 'infix': 'operator', 'punctuation': 'punctuation', delimiter: 'punctuation',
  'braces': 'punctuation', 'paren array': 'punctuation', 'paren dict': 'punctuation',
  'paren proc': 'punctuation', 'asterisk': 'operator', 'hash': 'operator', 'colon': 'punctuation',
  'istar': 'operator', 'question mark': 'operator', 'return': 'keyword', 'delimiter': 'punctuation',

  comment: 'comment', 'comment line': 'comment', linecomment: 'comment', blockcomment: 'comment',
  'block comment': 'comment', 'line comment': 'comment', 'comment block': 'comment',
  'blockcomment2': 'comment', 'blockcomment3': 'comment', 'comment-blocks': 'comment',
  'comment box': 'comment', 'comment key': 'comment', 'comment key error': 'error',
  'comment line bang': 'comment', 'comment line doc': 'commentDoc', 'comment: /* */': 'comment',
  'comment: [* *]': 'comment', 'comment nested': 'comment', 'comment otherwise': 'comment',
  'comment pascal': 'comment', 'comment stream': 'comment', 'comment li ne': 'comment',
  'commentline': 'comment', 'commentblock': 'comment', 'dsc comment': 'comment', 'dsc value': 'string',
  'function comment': 'commentDoc', 'module comment': 'comment', 'pod': 'comment', 'preface': 'comment',
  'commentkey': 'comment', 'comment doc': 'commentDoc', 'comment doc keyword': 'commentDoc',
  'comment doc keyword error': 'commentDoc', 'comment line doc': 'commentDoc', 'doc comment': 'commentDoc',
  'block doc comment': 'commentDoc', 'line doc comment': 'commentDoc', 'ml comment': 'comment',
  'multi-line comment': 'comment', 'single-line comment': 'comment', 'line comment: #': 'comment',
  'line comment: //': 'comment', 'sgml_comment': 'comment', 'sgm l_comment': 'comment',
  'documentation helper in comment': 'commentDoc', 'documentation macro in comment': 'commentDoc',
  'task marker': 'annotation', 'todo': 'annotation', 'task start/end': 'annotation',

  decorator: 'decorator', decorators: 'decorator', 'annotation': 'annotation', 'label': 'annotation',
  'lifetime': 'annotation', 'label to jump to with the goto statement': 'annotation',
  'preprocessor comment': 'comment', 'preprocessor comment doc': 'commentDoc',
  'preprocessor directive': 'preprocessor', 'preprocessor inline': 'preprocessor',
  'line comment doc': 'commentDoc', 'comment line doc': 'commentDoc',

  tag: 'tag', tagend: 'tag', tagunknown: 'tag', xmlstart: 'tag', xmlend: 'tag', sgml_command: 'tag',
  sgml_default: 'tag', sgml_param: 'tag', sgml_param: 'tag', 'tag name': 'tag', tagname: 'tag',
  'tag opening': 'tag', 'tag closing': 'tag', 'tag { <title height=100> }': 'tag',
  'sgmldefault': 'tag', 'xmlstart': 'tag', 'xmlend': 'tag', sgml_default: 'tag',

  attribute: 'attribute', attributeunknown: 'attribute', propertyname: 'attribute', class: 'attribute',
  pseudoclass: 'attribute', id: 'attribute', reference: 'attribute', 'reference (to a label)': 'attribute',
  'module attributes': 'attribute', 'user attributes': 'attribute', 'attribute': 'attribute',
  'node name': 'attribute', 'node name quoted': 'attribute', 'target': 'attribute',
  'object property': 'property', 'string var': 'string', 'property': 'property',
  'direction': 'attribute', 'option': 'keyword', 'directive operand': 'preprocessor',
  'filename': 'string', 'path': 'string', 'file { %/c/winnt/some.dll }': 'string',
  'email { joe@mail.dom }': 'link', 'url { ftp://there.dom }': 'link',
  'url': 'link', 'uri': 'link', 'compactiri': 'link', 'link': 'link', 'reference': 'attribute',
  'guid in key path': 'constant', 'guid in string': 'string', 'issue { #123-cd-456 }': 'constant',

  error: 'error', unknown_identifier: 'error', 'lexical error': 'error', 'unknown_pseudoclass': 'error',
  'unknown: error': 'error', 'syntax error': 'error', 'illegal': 'error', 'garbage': 'error',
  'unknown opcode': 'error', 'character too many': 'error', 'bytecount_wrong': 'error',
  'checksum_wrong': 'error', 'addressfield_unknown': 'error', 'rectype_unknown': 'error',
  'data_unknown': 'error', 'data_empty': 'error', 'string eol nc': 'error',

  'heading': 'heading', h1: 'heading', h2: 'heading', h3: 'heading', h4: 'heading', h5: 'heading',
  h6: 'heading', header: 'heading', header_statement: 'heading', 'main sections': 'heading',
  'sub sections': 'heading', 'subsection': 'heading', 'subsubsection': 'heading', 'subpage': 'heading',
  'page': 'heading', 'page ex': 'heading', 'section': 'heading', 'section group': 'heading',
  'sub brace': 'heading', 'node': 'default', 'complex': 'default',

  'strong': 'markupBold', 'strong 2 (not used)': 'markupBold', 'em1 (italic)': 'markupItalic',
  'em2 (underline)': 'markupItalic', 'strikeout': 'markupStrike', 'hrule': 'comment',
  'ulist': 'markupList', 'olist': 'markupList', 'blockquote': 'markupQuote',
  'prechar (not used)': 'markupCode', 'code': 'markupCode', 'code2': 'markupCode',
  'link': 'link', 'url': 'link',

  // Diff
  'added': 'diffAdded', 'deleted': 'diffRemoved', 'added key': 'diffAdded', 'removed key': 'diffRemoved',
  'command': 'keyword', 'position': 'number', 'header': 'heading',

  // Genéricos con valor semántico
  'function': 'function', 'identifier': 'default', 'identifiers': 'default',
  'name': 'variable', 'word': 'default', 'word in quote': 'string', 'symbol': 'constant',
  'symbol table': 'variable', 'super': 'variable', 'self': 'variable',
  'declaration': 'keyword', 'datasection': 'annotation', 'data section': 'annotation',
  'data': 'default', 'data_unknown': 'error', 'aspsymbol': 'variable',
  'literal': 'constant', 'special': 'annotation', 'predefined variable': 'variable',
  'global': 'variable', 'local': 'variable', 'event': 'keyword', 'module': 'namespace',
  'module name': 'namespace', 'import': 'keyword', 'filter': 'keyword', 'expand': 'keyword',
  'plugin': 'builtin', 'command': 'keyword', 'short command': 'keyword', 'starcommand': 'keyword',
  'math inline': 'string', 'math block': 'string', 'math instruction': 'keyword',
  'page': 'heading', 'predefined attributes': 'attribute',
  'enum domains': 'type', 'domain definitions': 'type', 'object definitions': 'type',
  'table definitions': 'type', 'object method': 'function', 'object property': 'property',
  'function definitions': 'function', 'function name': 'function',
  'label': 'annotation', 'preface': 'comment',
  'special selector': 'builtin', 'node name': 'attribute',
  'attribute': 'attribute', 'string variable': 'string',
  'key': 'property', 'key { }': 'property', 'value': 'string',
  'section key': 'property', 'default comment': 'comment',

  // Estilos propios de lenguajes heredados
  processors: 'keyword', argument: 'parameter', 'argument': 'parameter',
  'cpu instruction': 'keyword', 'ext instruction': 'keyword', register: 'variable',
  'non oid numbers': 'number', descriptors: 'type', scripttype: 'keyword',
  sent: 'string', comobj: 'builtin', 'clip properties': 'attribute',
  'table sql': 'type', param: 'parameter', 'hide symbol': 'keyword',
  linenum: 'preprocessor', parameter: 'parameter',
  instr: 'keyword', opcode: 'keyword', 'valid opcode': 'keyword',
  'a-rate variable': 'variable', 'k-rate variable': 'variable', 'i-rate variable': 'variable',
  extension: 'keyword', ip: 'number', record: 'keyword', capital: 'type',
  recstart: 'keyword', rectype: 'keyword', bytecount: 'number', noaddress: 'error',
  dataaddress: 'number', startaddress: 'number', extendedaddress: 'number',
  data_odd: 'string', data_even: 'string', checksum: 'number', reccount: 'number',
  defval: 'value', asm: 'keyword', array: 'variable', instruction: 'keyword',
  immeval: 'keyword', alias: 'keyword', tuple: 'constant', pair: 'constant',
  'tuple ( 127.0.0.1 )': 'constant', 'pair ( 800x600 )': 'constant',
  'value type': 'type', substitution: 'variable', postproc: 'preprocessor',
  'major': 'type', 'minor': 'type', anonymous: 'variable', locale: 'constant',
};


// Estilos con el mismo nombre pero distinto significado según el lenguaje.
const BY_LANGUAGE = {
  diff: { added: 'diffAdded', deleted: 'diffRemoved', header: 'diffHeader', position: 'diffHeader', command: 'diffHeader' },
  markdown: {},
  ini: { section: 'heading', key: 'property', value: 'string' },
  props: { key: 'property', value: 'string', section: 'heading', comment: 'comment' },
  makefile: { target: 'function', preprocessor: 'keyword', ideol: 'string' },
  html: { sgml_default: 'tag', sgml_command: 'tag', sgml_param: 'attribute', default: 'default' },
  php: {},
  bash: { 'function': 'function', variable: 'variable', 'string': 'string', 'keyword': 'keyword' },
  nsis: { section: 'heading', function: 'function', 'macro': 'keyword', 'user': 'variable' },
  tex: { command: 'keyword', special: 'annotation', group: 'punctuation' },
  latex: {
    'tag opening': 'punctuation', 'tag closing': 'punctuation', 'short command': 'keyword',
    'math inline': 'string', 'math block': 'string', 'command optional argument': 'string',
    'white space': 'default', 'verbatim segment': 'verbatim', 'syntax error': 'error',
    command: 'keyword', comment: 'comment', 'comment block': 'comment', 'math instruction': 'keyword',
    'special char': 'stringEscape',
  },
  asm: {},
  powershell: { variable: 'variable', 'cmdlet': 'builtin', 'function': 'function', 'comment': 'comment' },
  python: { commentline: 'comment', commentblock: 'comment', keyword: 'keyword' },
  sql: { keyword2: 'builtin', user1: 'builtin' },
  rebol: {},
  kix: {},
};

const RULES = [
  [/^SCE_MARKDOWN_/, markdownRole],
  [/^COMMENT/, commentRule],
  [/(STRING|QUOTE|TRIPLE|HEREDOC|HERE |LITERALSTRING|LONGQUOTE|BACKTICKS)/, stringRule],
  [/DOC.*COMMENT|COMMENT.*DOC/, () => 'commentDoc'],
  [/^(ERROR|ILLEGAL|GARBAGE|SYNTAX ERROR|UNKNOWN|LEXICAL ERROR|BAD STRING|BINARY \()/, () => 'error'],
  [/_WRONG$| UNKNOWN$|UNKNOWN$| TOO MANY$|NOT CLOSED$|ESCAPE ERROR$/, () => 'error'],
  [/^PREPROC|^IFDEF|^IF DEFINE|^WHILEDEF|^#IFDEF|^#ENDIF|^PREPROC/, () => 'preprocessor'],
  [/^(KEYWORD|KEYWORDS|KEWORD|LDKEYWORD|PREWORD|DEFWORDS|FOREACHDEF|RESERVED WORDS|USER KEYWORDS|IMPORTANT|DIRECTIVE|DOCUMENT|INSTRUCTION WORD)/, keywordRule],
  [/^(BUILTIN|BUILT-?IN|FUNC[0-9]|WINDOW INSTRUCTION|USER[0-9]|MACRO|DEFNAME|STD FUNCTION|DLL FUNCTIONS|PREPROCESSOR2|CMDLET|PLUGIN)/, () => 'builtin'],
  [/^(NUMBER|NUMERIC|HEX|BINNUMBER|MONEY|DATE|TIME)/, () => 'number'],
  [/^CHARACTER|^CHAR$|^BYTE CHARACTER|^F CHARACTER/, characterRule],
  [/ESCAPE|ENTITY/, () => 'stringEscape'],
  [/^VERBATIM/, () => 'verbatim'],
  [/REGEX/, () => 'regex'],
  [/^OPERATOR|^Q OPERATOR|^ASSIGN$|^ASSIGNMENT/, () => 'operator'],
  [/^TAG|^XMLSTART|^XMLEND|^SGML_|^SGMLDEFAULT/, tagRule],
  [/^ATTRIBUTE|^PROPERTYNAME|^CLASS$|^PSEUDOCLASS|^ID$|^REFERENCE|^MODIFIER$/, () => 'attribute'],
  [/^URL|^URI|^COMPACTIRI|^EMAIL|^LINK$/, () => 'link'],
  [/^ADDED|^ADDED KEY/, () => 'diffAdded'],
  [/^DELETED|^REMOVED KEY/, () => 'diffRemoved'],
  [/^HEADER/, () => 'heading'],
  [/^LABEL|^TASK MARKER|^LIFETIME|^DECORATOR|^ANNOTATION/, () => 'annotation'],
  [/^(VAR|VARIABLE|IDENTIFIER|GLOBAL|LOCAL|PARAM|PARAMETER|ARGUMENT|SELF|SUPER|WORD|NAME)$/, () => 'variable'],
  [/^(FUNCTION|FUNCTIONS|DEF NAME|FUNCTION WORD|OBJECT METHOD)/, () => 'function'],
  [/^(TYPE|TYPES|CLASS NAME|CLASSNAME|CLASS$)/, () => 'type'],
  [/^(CONSTANT|BOOL|BOOLEAN|NIL|ATOM|SCALAR|PREDEFINED CONSTANT)/, () => 'constant'],
  [/^(WHITE ?SPACE|DEFAULT|TEXT|IDENTIFIER|IDENTIFIERS|PUNCTUATION|DELIMITER|BRACES|SIMPLE ?STRING)/, () => 'default'],
];

function markdownRole(upper) {
  const rest = upper.slice('SCE_MARKDOWN_'.length);
  if (rest === 'DEFAULT') return 'default';
  if (rest.startsWith('STRONG')) return 'markupBold';
  if (rest.startsWith('EM')) return 'markupItalic';
  if (rest.startsWith('HEADER')) return 'heading';
  if (rest.startsWith('CODE')) return 'markupCode';
  if (rest === 'PRECHAR') return 'markupCode';
  if (rest === 'ULIST_ITEM' || rest === 'OLIST_ITEM') return 'markupList';
  if (rest === 'STRIKEOUT') return 'markupStrike';
  if (rest === 'HRULE') return 'comment';
  if (rest === 'LINK') return 'link';
  return null;
}

function commentRule(upper) {
  return upper.includes('DOC') ? 'commentDoc' : 'comment';
}

function stringRule(upper) {
  if (upper.includes('ERROR')) return 'error';
  if (upper.includes('ESCAPE')) return 'stringEscape';
  if (upper.includes('CHAR')) return 'character';
  if (upper.includes('VERBATIM')) return 'verbatim';
  return 'string';
}

function characterRule(upper) {
  if (upper.includes('ESCAPE')) return 'stringEscape';
  return 'character';
}

function keywordRule(upper) {
  if (upper.includes('TYPE') || upper.includes('DATATYPE')) return 'type';
  if (upper.includes('FUNCTION')) return 'builtin';
  return 'keyword';
}

function tagRule(upper) {
  if (upper.includes('CDATA')) return 'string';
  if (upper.includes('DOUBLESTRING') || upper.includes('SINGLESTRING')) return 'string';
  if (upper.includes('PARAM')) return 'attribute';
  if (upper.includes('COMMENT')) return 'comment';
  if (upper.includes('DEFAULT')) return 'tag';
  if (upper.includes('COMMAND')) return 'tag';
  return 'tag';
}

function normalize(name) {
  return name.trim().replace(/\s+/g, ' ').toUpperCase();
}

export function resolveRole(styleName, languageId) {
  const upper = normalize(styleName);
  const lang = BY_LANGUAGE[languageId] ?? {};
  for (const key of Object.keys(lang)) {
    if (normalize(key) === upper) return lang[key];
  }
  const md = markdownRole(upper);
  if (md) return md;
  const exact = EXACT[upper.toLowerCase()] ?? EXACT[upper];
  if (exact) {
    if (upper === 'KEYWORD2' && languageId !== 'sql') return 'builtin';
    return exact === 'user keyword' ? 'keyword' : exact;
  }
  for (const [pattern, handler] of RULES) {
    if (pattern.test(upper)) {
      const role = handler(upper);
      if (role) return role;
    }
  }
  return null;
}
