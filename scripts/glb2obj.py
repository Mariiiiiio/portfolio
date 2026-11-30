# Convert the single-mesh TRELLIS GLB (no node transforms, float32 attributes, uint32 indices) into an OBJ + MTL +
# texture zip for Mixamo's auto-rigger. Usage: python3 scripts/glb2obj.py in.glb texture.png out.zip
import io, json, struct, sys, zipfile
from PIL import Image

glb, tex, out = sys.argv[1:4]
b = open(glb, 'rb').read()
jl = struct.unpack('<I', b[12:16])[0]
j = json.loads(b[20:20 + jl])
bl = struct.unpack('<I', b[20 + jl:24 + jl])[0]
bin_ = b[28 + jl:28 + jl + bl]
assert all('matrix' not in n and 'rotation' not in n and 'scale' not in n and 'translation' not in n for n in j['nodes']), 'node transforms not handled'
prim = j['meshes'][0]['primitives'][0]

def read(acc_i, fmt, n_comp):
    a = j['accessors'][acc_i]; bv = j['bufferViews'][a['bufferView']]
    off = bv.get('byteOffset', 0) + a.get('byteOffset', 0); stride = bv.get('byteStride', struct.calcsize(fmt) * n_comp)
    return [struct.unpack_from('<' + fmt * n_comp, bin_, off + i * stride) for i in range(a['count'])]

pos = read(prim['attributes']['POSITION'], 'f', 3)
uv = read(prim['attributes']['TEXCOORD_0'], 'f', 2)
nrm = read(prim['attributes']['NORMAL'], 'f', 3)
idx = [i[0] for i in read(prim['indices'], 'I', 1)]

obj = io.StringIO()
obj.write('mtllib model.mtl\nusemtl body\n')
for p in pos: obj.write('v %.6f %.6f %.6f\n' % p)
for t in uv: obj.write('vt %.6f %.6f\n' % (t[0], 1 - t[1]))  # glTF v runs down, OBJ v runs up
for n in nrm: obj.write('vn %.5f %.5f %.5f\n' % n)
for k in range(0, len(idx), 3):
    a, c, d = (i + 1 for i in idx[k:k + 3])
    obj.write(f'f {a}/{a}/{a} {c}/{c}/{c} {d}/{d}/{d}\n')

img = io.BytesIO()
Image.open(tex).convert('RGB').resize((2048, 2048), Image.LANCZOS).save(img, 'JPEG', quality=90)
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
    z.writestr('model.obj', obj.getvalue())
    z.writestr('model.mtl', 'newmtl body\nKd 1 1 1\nmap_Kd texture.jpg\n')
    z.writestr('texture.jpg', img.getvalue())
print(out, len(pos), 'verts', len(idx) // 3, 'tris')
