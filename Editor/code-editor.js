import { basicSetup } from 'codemirror'
import { EditorView, keymap } from '@codemirror/view'
import { StreamLanguage } from '@codemirror/language'
import { autocompletion, acceptCompletion } from '@codemirror/autocomplete'
import { linter } from '@codemirror/lint'
import { oneDark } from '@codemirror/theme-one-dark'
import metadata from '../Tools/VSCode/language.js'

const { types, directions, functions, contextAt } = metadata
const keywords = 'if else while for break continue const on start fixed frame return void'.split(' ')
const syntax=StreamLanguage.define({
  startState:()=>({ comment:false }),
  token(stream,state){
    if(stream.eatSpace())return null
    if(stream.match('//')){stream.skipToEnd();return 'comment'}
    if(state.comment||stream.match('/*')){
      state.comment=true
      if(stream.skipTo('*/')){stream.pos+=2;state.comment=false}
      else stream.skipToEnd()
      return 'comment'
    }
    if(stream.match(/^"(?:[^"\\]|\\.)*"?/))return 'string'
    if(stream.match(/^\d+(?:\.\d+)?/))return 'number'
    if(stream.match(/^[A-Za-z_]\w*/)){
      const word=stream.current()
      if(types.includes(word))return 'typeName'
      if(keywords.includes(word))return 'keyword'
      if(['true','false'].includes(word)||Object.hasOwn(directions,word))return 'bool'
      if(functions.has(word)||stream.match(/^\s*\(/,false))return 'variableName.function'
      return 'variableName'
    }
    return '+-*/%=!<>|&'.includes(stream.next())?'operator':null
  },
  languageData:{commentTokens:{line:'//',block:{open:'/*',close:'*/'}}}
})
function complete(ctx){
  const word=ctx.matchBefore(/\w*/)
  const prefix=ctx.state.sliceDoc(0,ctx.pos)
  const info=contextAt(prefix)
  if(info.inside||!word)return null
  const member=/(\w+|\))\.\w*$/.exec(prefix)
  if(!word.text&&!ctx.explicit&&!member)return null
  const options=[]
  if(member){
    const names=member[1]==='Vector3'?Object.keys(directions):['x','y','z']
    for(const label of names) options.push({label,type:'property'})
  }else{
    for(const label of [...keywords,...types,'true','false'])options.push({label,type:'keyword'})
    for(const [label,entry] of info.vars)options.push({label,type:'variable',detail:entry.type,boost:10})
    for(const fn of [...functions.values(),...info.userFunctions.values()]){
      options.push({label:fn.name,type:'function',detail:fn.label,info:fn.description})
    }
  }
  return {from:word.from,options,validFor:/^\w*$/}
}

export function makeEditor(parent,source,status){
  const diagnostics=linter(async view=>{
    const doc=view.state.doc
    const response=await window.nova.fields(doc.toString())
    if(view.state.doc!==doc||!parent.isConnected)return []
    status.textContent=response.error||'✓ Hata bulunamadı'
    status.className=response.error?'error':'purple'
    const m=/^:(\d+):(\d+) \[(N\d+)\] (.+)/.exec(response.error||'')
    if(!m)return []
    const line=doc.line(Math.min(doc.lines,+m[1]))
    const index=line.from+Array.from(line.text).slice(0,+m[2]-1).join('').length
    const from=Math.max(0,Math.min(index,doc.length-1))
    const to=Math.min(doc.length,from+(/^\w+/.exec(doc.sliceString(from,line.to))?.[0].length||1))
    return [{from,to,severity:'error',message:m[3]+' · '+m[4]}]
  },{delay:250})
  const editor=new EditorView({parent,doc:source,extensions:[
    basicSetup,oneDark,syntax,diagnostics,autocompletion({override:[complete]}),
    keymap.of([{key:'Tab',run:v=>{
      if(acceptCompletion(v))return true
      v.dispatch(v.state.replaceSelection('    '));return true
    }},{key:'Mod-s',run:()=>{document.getElementById('accept').click();return true}}]),
    EditorView.theme({
      '&':{height:'49vh',fontSize:'13px',backgroundColor:'#161720'},
      '.cm-scroller':{fontFamily:'Mono, monospace',lineHeight:'1.7',overflow:'auto'},
      '.cm-gutters':{backgroundColor:'#191a22'},
      '.cm-content':{caretColor:'#c0aaff'}
    })
  ]})
  editor.focus()
  return {get:()=>editor.state.doc.toString(),destroy:()=>editor.destroy()}
}
