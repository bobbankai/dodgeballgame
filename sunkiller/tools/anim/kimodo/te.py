"""Kimodo's text encoder (Llama-3 LLM2Vec, bidirectional) read layer by layer from a GGUF file: 8 GB on disk, about 1.5 GB in memory.
   embed(list of texts) -> (n, 4096); results are kept in a cache folder."""
import os, json, hashlib, time, numpy as np, torch
S=os.environ['KIMODO_HOME']; F=S+'/te/Llama-3-LLM2Vec-8B-Kimodo-TextEncoder-Q8_0.gguf'; IDX=S+'/te/index.json'; TOK=S+'/te/tokenizer.json'; CACHE=S+'/cache'
def index():
    if os.path.exists(IDX) and os.path.exists(TOK): return json.load(open(IDX))
    from gguf import GGUFReader
    r=GGUFReader(F); d={t.name:[int(t.data_offset),[int(x) for x in t.shape],t.tensor_type.name,int(t.n_bytes)] for t in r.tensors}; json.dump(d,open(IDX,'w'))
    toks=r.fields['tokenizer.ggml.tokens'].contents(); merges=r.fields['tokenizer.ggml.merges'].contents(); types=r.fields['tokenizer.ggml.token_type'].contents()
    from tokenizers import Tokenizer, models, pre_tokenizers, decoders, Regex, AddedToken
    t=Tokenizer(models.BPE(vocab={x:i for i,x in enumerate(toks)}, merges=[tuple(m.split(' ')) for m in merges], ignore_merges=True))
    t.pre_tokenizer=pre_tokenizers.Sequence([pre_tokenizers.Split(Regex(r"(?i:'s|'t|'re|'ve|'m|'ll|'d)|[^\r\n\p{L}\p{N}]?\p{L}+|\p{N}{1,3}| ?[^\s\p{L}\p{N}]+[\r\n]*|\s*[\r\n]+|\s+(?!\S)|\s+"),behavior='isolated',invert=False),pre_tokenizers.ByteLevel(add_prefix_space=False,trim_offsets=True,use_regex=False)])
    t.decoder=decoders.ByteLevel(); t.add_special_tokens([AddedToken(toks[i],special=True) for i in range(len(toks)) if types[i]==3]); t.save(TOK); return d
def load(mm,d,name):
    off,sh,ty,n=d[name]; raw=mm[off:off+n]
    if ty=='F32': return torch.from_numpy(np.frombuffer(raw,np.float32).copy()).reshape(*sh[::-1])
    b=np.frombuffer(raw,np.uint8).reshape(-1,34); sc=np.ascontiguousarray(b[:,:2]).view(np.float16).astype(np.float32); q=torch.from_numpy(np.ascontiguousarray(b[:,2:]).view(np.int8)).float(); return (q*torch.from_numpy(sc)).reshape(*sh[::-1])
def rows(mm,d,ids):
    off,sh,ty,n=d['token_embd.weight']; w=sh[0]; bl=w//32*34; out=np.empty((len(ids),w),np.float32)
    for k,i in enumerate(ids): b=np.frombuffer(mm[off+i*bl:off+(i+1)*bl],np.uint8).reshape(-1,34); out[k]=(np.ascontiguousarray(b[:,2:]).view(np.int8).astype(np.float32)*np.ascontiguousarray(b[:,:2]).view(np.float16).astype(np.float32)).reshape(-1)
    return torch.from_numpy(out)
@torch.inference_mode()
def run(texts,log=True):
    from tokenizers import Tokenizer
    d=index(); tk=Tokenizer.from_file(TOK); mm=np.memmap(F,np.uint8,'r'); seqs=[]; tail=[]
    for x in texts: seqs.append(tk.encode('<|begin_of_text|><|start_header_id|>user<|end_header_id|>\n\n'+x+'<|eot_id|>',add_special_tokens=False).ids); tail.append(len(tk.encode(x+'<|eot_id|>',add_special_tokens=False).ids))
    if log: print('tokens',[len(s) for s in seqs],seqs[0][:12])
    B=len(seqs); L=max(map(len,seqs)); ids=np.full((B,L),128001); mask=torch.zeros(B,L,dtype=torch.bool)
    for i,s in enumerate(seqs): ids[i,:len(s)]=s; mask[i,:len(s)]=True
    x=rows(mm,d,ids.reshape(-1).tolist()).reshape(B,L,4096); H,KV,hd=32,8,128
    fr=1/(500000.0**(torch.arange(0,hd,2).float()/hd)); a=torch.arange(L).float()[:,None]*fr; cs,sn=a.cos()[None,None],a.sin()[None,None]
    def rope(v): p,q=v[...,0::2],v[...,1::2]; return torch.stack([p*cs-q*sn,p*sn+q*cs],-1).flatten(-2)
    def norm(v,w): return v*torch.rsqrt(v.pow(2).mean(-1,keepdim=True)+1e-5)*w
    am=mask[:,None,None,:]; t0=time.time()
    for l in range(32):
        g=lambda n: load(mm,d,f'blk.{l}.{n}.weight'); h=norm(x,g('attn_norm')); q=(h@g('attn_q').T).view(B,L,H,hd).transpose(1,2); k=(h@g('attn_k').T).view(B,L,KV,hd).transpose(1,2); v=(h@g('attn_v').T).view(B,L,KV,hd).transpose(1,2)
        q,k=rope(q),rope(k); k=k.repeat_interleave(H//KV,1); v=v.repeat_interleave(H//KV,1); o=torch.nn.functional.scaled_dot_product_attention(q,k,v,attn_mask=am); x=x+o.transpose(1,2).reshape(B,L,4096)@g('attn_output').T
        h=norm(x,g('ffn_norm')); x=x+(torch.nn.functional.silu(h@g('ffn_gate').T)*(h@g('ffn_up').T))@g('ffn_down').T
    x=norm(x,load(mm,d,'output_norm.weight'))
    if log: print('encoded in %.0f s'%(time.time()-t0))
    return torch.stack([x[i,len(seqs[i])-tail[i]:len(seqs[i])].mean(0) for i in range(B)])
def embed(texts):
    os.makedirs(CACHE,exist_ok=True); p=lambda x: f"{CACHE}/{hashlib.sha1(x.encode()).hexdigest()[:20]}.npy"; todo=[x for x in dict.fromkeys(texts) if x.strip() and not os.path.exists(p(x))]
    for i in range(0,len(todo),24):
        for x,e in zip(todo[i:i+24],run(todo[i:i+24])): np.save(p(x),e.numpy())
    return torch.stack([torch.from_numpy(np.load(p(x))) if x.strip() else torch.zeros(4096) for x in texts])
class Encoder:
    device='cpu'
    def __call__(self,texts):
        if isinstance(texts,str): texts=[texts]
        return embed(texts)[:,None],[1]*len(texts)
    def to(self,*a,**k): return self
    def eval(self): return self
if __name__=='__main__':
    import sys; T=sys.argv[1:] or ['A person walks forward.','A person is walking ahead slowly.','A person swings a sword horizontally with both hands.','A person slashes with a sword.','A person cries on the ground.']; e=embed(T); e=e/e.norm(dim=-1,keepdim=True); print(np.round((e@e.T).numpy(),2))
