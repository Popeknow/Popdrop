import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Archive, ArrowUpRight, Bookmark, Check, CheckCircle2, ChevronDown, CircleHelp,
  Command, File, FileText, Filter, Folder, Grid2X2, Image as ImageIcon, Inbox,
  Link as LinkIcon, ListTodo, MoreHorizontal, Plus, Search, Settings2, Sparkles,
  Trash2, Upload, Video, X, Zap, Menu, ExternalLink, LayoutGrid
} from 'lucide-react'
import { seedBoards } from './seed'
import type { Board, ItemType, SavedItem } from './types'

const STORAGE_KEY = 'popebrainn-v1'
const readData = (): Board[] => {
  try { const raw = localStorage.getItem(STORAGE_KEY); return raw ? JSON.parse(raw) : seedBoards }
  catch { return seedBoards }
}
const uid = () => Math.random().toString(36).slice(2, 10)
const typeLabel: Record<string,string> = {all:'All Items',image:'Images',video:'Videos',file:'Files',link:'Links',task:'Tasks',note:'Notes'}
const IconFor = ({type,size=15}:{type:string,size?:number}) => {
  const props = {size, strokeWidth:1.8}
  if(type==='image') return <ImageIcon {...props}/>
  if(type==='video') return <Video {...props}/>
  if(type==='file') return <File {...props}/>
  if(type==='link') return <LinkIcon {...props}/>
  if(type==='task') return <ListTodo {...props}/>
  return <FileText {...props}/>
}
function App() {
  const [boards,setBoards] = useState<Board[]>(readData)
  const [view,setView] = useState<'home'|'boards'|'archive'|'trash'>('home')
  const [filter,setFilter] = useState('all')
  const [query,setQuery] = useState('')
  const [selected,setSelected] = useState<string|null>(null)
  const [modal,setModal] = useState<'board'|'item'|null>(null)
  const [mobileOpen,setMobileOpen] = useState(false)
  const [toast,setToast] = useState('')
  const [trash,setTrash] = useState<Board[]>([])
  const [boardTitle,setBoardTitle] = useState('')
  const [boardSubtitle,setBoardSubtitle] = useState('')
  const [itemTitle,setItemTitle] = useState('')
  const [itemUrl,setItemUrl] = useState('')
  const [itemType,setItemType] = useState<ItemType>('link')
  const [itemNote,setItemNote] = useState('')
  const [itemImage,setItemImage] = useState('')
  const [targetBoard,setTargetBoard] = useState('')
  const [dropActive,setDropActive] = useState(false)
  const searchRef = useRef<HTMLInputElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(()=>{localStorage.setItem(STORAGE_KEY,JSON.stringify(boards))},[boards])
  useEffect(()=>{
    const handler=(e:KeyboardEvent)=>{
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();searchRef.current?.focus()}
      if(e.key==='Escape'){setModal(null);setSelected(null);setQuery('')}
    }
    window.addEventListener('keydown',handler);return()=>window.removeEventListener('keydown',handler)
  },[])
  useEffect(()=>{if(toast){const t=setTimeout(()=>setToast(''),2400);return()=>clearTimeout(t)}},[toast])

  const activeBoards=boards.filter(b=>!b.archived)
  const allItems=boards.flatMap(b=>b.items.map(i=>({...i,boardId:b.id,boardTitle:b.title})))
  const counts:Record<string,number>={all:allItems.length,image:0,video:0,file:0,link:0,task:0,note:0}
  allItems.forEach(i=>{counts[i.type]=(counts[i.type]||0)+1})
  const tasks=allItems.filter(i=>i.type==='task')
  const done=tasks.filter(i=>i.done).length
  const visibleBoards=useMemo(()=>{
    const q=query.trim().toLowerCase()
    return boards.filter(b=>{
      if(view==='archive'&&!b.archived)return false
      if(view!=='archive'&&b.archived)return false
      if(view==='trash')return false
      const typeOk=filter==='all'||b.items.some(i=>i.type===filter)
      const queryOk=!q||[b.title,b.subtitle,...b.items.flatMap(i=>[i.title,i.description||'',i.url||''])].join(' ').toLowerCase().includes(q)
      return typeOk&&queryOk
    })
  },[boards,view,filter,query])
  const selectedBoard=boards.find(b=>b.id===selected)
  const usedCount=allItems.length
  const saveBoard=()=>{
    if(!boardTitle.trim())return
    setBoards(p=>[{id:uid(),title:boardTitle.trim(),subtitle:boardSubtitle||'A new space for your ideas',color:'#eee8ff',cover:'https://images.unsplash.com/photo-1497366754035-f200968a6e72?w=900&q=85',items:[]},...p])
    setBoardTitle('');setBoardSubtitle('');setModal(null);setToast('สร้างบอร์ดใหม่แล้ว')
  }
  const addItem=(boardId:string,data:Partial<SavedItem>)=>{
    const item:SavedItem={id:uid(),type:(data.type||'link') as ItemType,title:data.title||'Untitled',description:data.description,url:data.url,image:data.image,createdAt:new Date().toISOString(),done:false}
    setBoards(p=>p.map(b=>b.id===boardId?{...b,items:[item,...b.items]}:b))
    setModal(null);setItemTitle('');setItemUrl('');setItemNote('');setItemImage('');setToast('บันทึกเข้า PopeBrainn แล้ว')
  }
  const saveItem=()=>{
    if(!itemTitle.trim())return
    const boardId=targetBoard||activeBoards[0]?.id
    if(!boardId){setToast('สร้างบอร์ดก่อนเพื่อบันทึกไอเทม');return}
    addItem(boardId,{type:itemType,title:itemTitle.trim(),url:itemUrl.trim()||undefined,description:itemNote.trim()||undefined,image:itemImage||undefined})
  }
  const toggleTask=(boardId:string,itemId:string)=>{
    setBoards(p=>p.map(b=>b.id===boardId?{...b,items:b.items.map(i=>i.id===itemId?{...i,done:!i.done}:i)}:b))
  }
  const removeBoard=(id:string)=>{
    const b=boards.find(x=>x.id===id);if(!b)return
    setTrash(p=>[b,...p]);setBoards(p=>p.filter(x=>x.id!==id));setSelected(null);setToast('ย้ายบอร์ดไป Trash แล้ว')
  }
  const archiveBoard=(id:string)=>{
    setBoards(p=>p.map(b=>b.id===id?{...b,archived:!b.archived}:b));setSelected(null);setToast('อัปเดตสถานะบอร์ดแล้ว')
  }
  const restoreBoard=(id:string)=>{const b=trash.find(x=>x.id===id);if(b)setBoards(p=>[...p,b]);setTrash(p=>p.filter(x=>x.id!==id))}
  const openItemModal=(boardId?:string)=>{
    setTargetBoard(boardId||activeBoards[0]?.id||'');setItemTitle('');setItemUrl('');setItemNote('');setItemImage('');setItemType('link');setModal('item')
  }
  const handleFiles=(files:FileList|null,boardId?:string)=>{
    if(!files?.length)return
    Array.from(files).forEach(file=>{
      const reader=new FileReader()
      reader.onload=()=>addItem(boardId||activeBoards[0]?.id||'',{type:file.type.startsWith('image/')?'image':'file',title:file.name,description:`${(file.size/1024/1024).toFixed(2)} MB`,image:file.type.startsWith('image/')?String(reader.result):undefined})
      reader.readAsDataURL(file)
    })
  }
  const universalPaste=(e:React.ClipboardEvent<HTMLDivElement>)=>{
    const text=e.clipboardData.getData('text').trim()
    if(text){const isUrl=/^https?:\/\//i.test(text);setItemType(isUrl?'link':'note');setItemTitle(isUrl?new URL(text).hostname:text.slice(0,48));setItemUrl(isUrl?text:'');setItemNote(isUrl?'':text);setTargetBoard(activeBoards[0]?.id||'');setModal('item')}
  }
  const openBoard=(id:string)=>setSelected(id)
  const navButton=(id:string,label:string,Icon:any,number?:number)=>{
    const active=view===id
    return <button key={id} onClick={()=>{setView(id as any);setSelected(null);setMobileOpen(false)}} className={`nav-link ${active?'active':''}`}><Icon size={17}/><span>{label}</span>{number!==undefined&&<small>{number}</small>}</button>
  }
  const Sidebar=()=> <aside className={`sidebar ${mobileOpen?'mobile-show':''}`}>
    <div className="brand"><div className="brand-mark"><Bookmark size={20} fill="white"/></div><div><b>PopeBrainn</b><span>YOUR SECOND BRAIN</span></div><button className="icon-btn mobile-close" onClick={()=>setMobileOpen(false)}><X size={18}/></button></div>
    <button className="new-board" onClick={()=>setModal('board')}><Plus size={17}/> New Board</button>
    <div className="side-label">WORKSPACE</div>
    {navButton('home','Home',Grid2X2)}
    {navButton('boards','My Boards',Folder,activeBoards.length)}
    {navButton('archive','Archive',Archive,boards.filter(b=>b.archived).length)}
    {navButton('trash','Trash',Trash2,trash.length)}
    <div className="side-label filter-label">QUICK FILTERS <button className="tiny-icon" onClick={()=>setFilter('all')}><Filter size={13}/></button></div>
    {(['all','image','video','file','link','task'] as const).map(k=><button key={k} className={`nav-link filter-link ${filter===k?'active':''}`} onClick={()=>{setFilter(k);setView('home');setSelected(null);setMobileOpen(false)}}><IconFor type={k} size={16}/><span>{typeLabel[k]}</span><small>{counts[k]||0}</small></button>)}
    <div className="sidebar-bottom"><div className="storage-card"><div className="storage-head"><span>Storage</span><span>12% used</span></div><div className="storage-track"><i/></div><p>Your ideas are safe here ✨</p></div><button className="nav-link"><Settings2 size={17}/><span>Settings</span></button><div className="profile"><div className="avatar">P</div><div><b>Personal Space</b><span>Free plan</span></div><MoreHorizontal size={18}/></div></div>
  </aside>

  const progress=(b:Board)=>{const ts=b.items.filter(i=>i.type==='task');return ts.length?Math.round(ts.filter(i=>i.done).length/ts.length*100):0}
  const BoardCard=({b}:{b:Board})=><article className="board-card" onClick={()=>openBoard(b.id)}>
    <div className="cover-wrap"><img src={b.cover} alt="" onError={e=>{(e.currentTarget as HTMLImageElement).style.opacity='0'}}/><div className="cover-shade"/><span className="cover-tag"><Sparkles size={12}/> COLLECTION</span><button className="cover-more" onClick={e=>{e.stopPropagation();setSelected(b.id)}}><MoreHorizontal size={18}/></button><div className="cover-title">{b.title}</div></div>
    <div className="board-content"><p className="board-subtitle">{b.subtitle}</p><div className="board-meta"><span><Bookmark size={13}/>{b.items.length} items</span><span>{b.items.filter(i=>i.type==='task').length} tasks</span></div>
      {b.items.some(i=>i.type==='task')&&<><div className="progress-line"><i style={{width:`${progress(b)}%`}}/></div><div className="progress-caption"><span>Progress</span><b>{progress(b)}%</b></div></>}
      <div className="mini-items">{b.items.slice(0,3).map(i=><span key={i.id} className="mini-item"><IconFor type={i.type} size={12}/>{i.title}</span>)}{b.items.length>3&&<span className="more-items">+{b.items.length-3} more</span>}</div>
    </div>
  </article>

  const ItemCard=({item,boardId}:{item:SavedItem,boardId:string})=><div className="saved-item">
    {item.image&&<img className="item-image" src={item.image} alt=""/>}
    <div className="item-top"><span className={`type-chip ${item.type}`}><IconFor type={item.type} size={12}/>{typeLabel[item.type]||'Note'}</span><button className="tiny-icon" onClick={()=>setBoards(p=>p.map(b=>b.id===boardId?{...b,items:b.items.filter(x=>x.id!==item.id)}:b))}><Trash2 size={14}/></button></div>
    <b>{item.title}</b>{item.description&&<p>{item.description}</p>}
    {item.type==='task'?<button className={`task-check ${item.done?'checked':''}`} onClick={()=>toggleTask(boardId,item.id)}>{item.done?<CheckCircle2 size={15}/>:<span className="empty-check"/>}{item.done?'Completed':'Mark as done'}</button>:item.url?<a className="item-url" href={item.url} target="_blank" rel="noreferrer">{new URL(item.url).hostname}<ExternalLink size={12}/></a>:null}
  </div>

  return <div className="app-shell">
    <Sidebar/>
    {mobileOpen&&<div className="mobile-scrim" onClick={()=>setMobileOpen(false)}/>}
    <main className="main-area">
      <header className="topbar"><button className="icon-btn mobile-menu" onClick={()=>setMobileOpen(true)}><Menu size={20}/></button><div className="breadcrumb">Workspace <span>/</span> <b>{view==='home'?'Home':view==='boards'?'My Boards':view==='archive'?'Archive':'Trash'}</b></div><div className="top-actions"><div className="search-box"><Search size={17}/><input ref={searchRef} value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search anything..." /><kbd>⌘ K</kbd></div><button className="help-btn" title="Help"><CircleHelp size={18}/></button><div className="top-avatar">P</div></div></header>
      <div className="page-content">
        {view!=='trash'?<>
          <section className="hero"><div className="hero-copy"><div className="eyebrow"><span className="spark-dot"/> YOUR SPACE, YOUR PACE</div><h1>{view==='archive'?'A little space to pause.':'Good morning, thinker'} <span>✳</span></h1><p>{view==='archive'?'Your archived collections, tucked away for another day.':'All the things you love, learn, and want to remember — in one lovely place.'}</p><button className="hero-cta" onClick={()=>openItemModal()}><Plus size={16}/> Save something new</button></div><div className="hero-art"><div className="art-orbit orbit-one"/><div className="art-orbit orbit-two"/><div className="art-note note-one"><Bookmark size={17}/></div><div className="art-note note-two"><ImageIcon size={19}/></div><div className="art-note note-three"><Sparkles size={20}/></div><div className="art-center"><BrainIcon/></div></div><div className="hero-stats"><div><span>Boards</span><b>{activeBoards.length.toString().padStart(2,'0')}</b></div><i/><div><span>Saved items</span><b>{usedCount.toString().padStart(2,'0')}</b></div><i/><div><span>Tasks completed</span><b>{done}/{tasks.length}</b></div></div></section>
          <div className="section-heading"><div><div className="section-kicker">{view==='archive'?'YOUR ARCHIVE':'YOUR COLLECTIONS'}</div><h2>{view==='archive'?'Archived boards':'Made for your mind'} <span>✦</span></h2><p>{query?`Search results for “${query}”`:'A visual home for everything worth keeping.'}</p></div><div className="heading-actions"><button className="sort-btn"><Filter size={14}/> Recently added <ChevronDown size={14}/></button><button className="add-board-btn" onClick={()=>setModal('board')}><Plus size={16}/> New Board</button></div></div>
          <div className="board-grid">
            {visibleBoards.map(b=><BoardCard key={b.id} b={b}/>)}
            {view!=='archive'&&<button className="add-card" onClick={()=>setModal('board')}><div className="add-card-icon"><Plus size={22}/></div><b>Create a new board</b><span>Give your next big idea a home.</span><div className="add-card-bottom">START A COLLECTION <ArrowUpRight size={14}/></div></button>}
          </div>
          {visibleBoards.length===0&&<div className="empty-state"><div><Search size={25}/></div><b>Nothing found just yet</b><p>Try another keyword or create a new collection.</p><button onClick={()=>{setQuery('');setFilter('all')}}>Clear filters</button></div>}
          <div className="bottom-tip"><div className="tip-icon"><Zap size={16}/></div><span><b>Little tip:</b> Paste any link, text, or image into your space to save it in a snap.</span><kbd>⌘ V</kbd></div>
        </>:<><div className="section-heading trash-heading"><div><div className="section-kicker">CLEAN SLATE</div><h2>Trash <span>✦</span></h2><p>Things you remove will live here until you restore them.</p></div></div>{trash.map(b=><div className="trash-row" key={b.id}><Folder size={18}/><b>{b.title}</b><button onClick={()=>restoreBoard(b.id)}>Restore</button></div>)}{trash.length===0&&<div className="empty-state"><div><Trash2 size={25}/></div><b>Your trash is empty</b><p>Nothing to see here. Keep collecting!</p></div>}</>}
      </div>
    </main>

    {selectedBoard&&<div className="drawer-backdrop" onClick={()=>setSelected(null)}><section className="board-drawer" onClick={e=>e.stopPropagation()}><div className="drawer-cover" style={{backgroundImage:`linear-gradient(0deg,rgba(20,15,34,.5),transparent),url(${selectedBoard.cover})`}}><button className="drawer-close" onClick={()=>setSelected(null)}><X size={18}/></button><span className="cover-tag"><Sparkles size={12}/> COLLECTION</span><h2>{selectedBoard.title}</h2><p>{selectedBoard.subtitle}</p></div><div className="drawer-body"><div className="drawer-toolbar"><div><b>{selectedBoard.items.length} saved items</b><span>Everything in one place</span></div><div className="drawer-actions"><button className="icon-btn" title="Archive" onClick={()=>archiveBoard(selectedBoard.id)}><Archive size={17}/></button><button className="icon-btn danger" title="Delete board" onClick={()=>removeBoard(selectedBoard.id)}><Trash2 size={17}/></button><button className="add-board-btn" onClick={()=>openItemModal(selectedBoard.id)}><Plus size={15}/> Add item</button></div></div>
      {selectedBoard.items.some(i=>i.type==='task')&&<div className="checklist-panel"><div className="checklist-title"><span><CheckCircle2 size={16}/> Your checklist</span><b>{selectedBoard.items.filter(i=>i.type==='task'&&i.done).length}/{selectedBoard.items.filter(i=>i.type==='task').length} done</b></div>{selectedBoard.items.filter(i=>i.type==='task').map(i=><button key={i.id} className="check-row" onClick={()=>toggleTask(selectedBoard.id,i.id)}><span className={`check-square ${i.done?'is-done':''}`}>{i.done&&<Check size={13}/>}</span><span className={i.done?'task-done':''}>{i.title}</span></button>)}</div>}
      <div className="items-heading"><b>Saved for later</b><span>{selectedBoard.items.length} items</span></div><div className="items-grid">{selectedBoard.items.map(i=><ItemCard key={i.id} item={i} boardId={selectedBoard.id}/>)}</div>
      <div className="drop-zone" onDragOver={e=>{e.preventDefault();setDropActive(true)}} onDragLeave={()=>setDropActive(false)} onDrop={e=>{e.preventDefault();setDropActive(false);handleFiles(e.dataTransfer.files,selectedBoard.id)}} onClick={()=>fileRef.current?.click()}><Upload size={18}/><b>Drop files here or browse</b><span>Images, PDFs, and documents</span></div>
    </div></section></div>}

    {modal&&<div className="modal-backdrop" onClick={()=>setModal(null)}><div className="modal" onClick={e=>e.stopPropagation()}><div className="modal-head"><div><span className="section-kicker">{modal==='board'?'MAKE SPACE FOR IDEAS':'UNIVERSAL SAVE'}</span><h3>{modal==='board'?'Create a new board':'Save to PopeBrainn'}</h3></div><button className="icon-btn" onClick={()=>setModal(null)}><X size={18}/></button></div>
      {modal==='board'?<div className="form-stack"><label>Board name<input autoFocus value={boardTitle} onChange={e=>setBoardTitle(e.target.value)} placeholder="e.g. Side project ideas"/></label><label>A little description<input value={boardSubtitle} onChange={e=>setBoardSubtitle(e.target.value)} placeholder="What's this collection about?"/></label><button className="primary-btn" onClick={saveBoard} disabled={!boardTitle.trim()}><Plus size={16}/> Create board</button></div>:<div className="form-stack" onPaste={universalPaste} onDragOver={e=>{e.preventDefault();setDropActive(true)}} onDragLeave={()=>setDropActive(false)} onDrop={e=>{e.preventDefault();setDropActive(false);handleFiles(e.dataTransfer.files)}}><div className="type-picker">{(['link','image','video','file','note','task'] as ItemType[]).map(t=><button key={t} className={itemType===t?'selected':''} onClick={()=>setItemType(t)}><IconFor type={t} size={15}/>{typeLabel[t]||'Note'}</button>)}</div><label>Title<input autoFocus value={itemTitle} onChange={e=>setItemTitle(e.target.value)} placeholder="Give it a memorable name"/></label>{['link','video'].includes(itemType)&&<label>URL<input value={itemUrl} onChange={e=>setItemUrl(e.target.value)} placeholder="https://..."/></label>}{['note','task'].includes(itemType)&&<label>Note<textarea value={itemNote} onChange={e=>setItemNote(e.target.value)} placeholder="Write something worth remembering..."/></label>}<label>Save to<select value={targetBoard} onChange={e=>setTargetBoard(e.target.value)}>{activeBoards.map(b=><option value={b.id} key={b.id}>{b.title}</option>)}</select></label><div className="upload-inline" onClick={()=>fileRef.current?.click()}><Upload size={16}/> Add an image or file <span>Browse</span></div><button className="primary-btn" onClick={saveItem} disabled={!itemTitle.trim()}><Bookmark size={16}/> Save to my brain</button><p className="privacy-note"><Sparkles size={13}/> Your saves stay on this device.</p></div>}
    </div></div>}
    <input ref={fileRef} type="file" hidden multiple onChange={e=>{handleFiles(e.target.files,selected||targetBoard);e.currentTarget.value=''}}/>
    {toast&&<div className="toast"><CheckCircle2 size={17}/>{toast}</div>}
  </div>
}

function BrainIcon(){return <div className="brain-shape"><Sparkles size={27}/><span/></div>}
export default App
