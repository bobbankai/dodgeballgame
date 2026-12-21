// raw/human_plain.glb: the sister game's clips without meshopt, so Python can read them
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions'; import { MeshoptDecoder } from 'meshoptimizer';
await MeshoptDecoder.ready; const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const d = await io.read('../emberfall/public/assets/anims/human.glb'); for (const e of d.getRoot().listExtensionsUsed()) if (e.extensionName === EXTMeshoptCompression.EXTENSION_NAME) e.dispose(); await io.write('raw/human_plain.glb', d);
