// three's shading language, loosely typed: node graphs are built dynamically here and the generated types get in the way.
import * as TSL from 'three/tsl';
const T = TSL as any;
export const {
  Fn, uniform, uniformArray, texture, textureLoad, uv, attribute, vertexColor, positionLocal, positionWorld, positionView, positionGeometry, normalLocal, normalWorld, normalView, tangentWorld,
  ivec2, cameraPosition, cameraViewMatrix, cameraProjectionMatrix, cameraWorldMatrix, cameraNear, cameraFar, cameraProjectionMatrixInverse, modelViewMatrix, modelWorldMatrix,
  screenUV, screenSize, screenCoordinate, perspectiveDepthToViewZ, mix, smoothstep, step, clamp, saturate, float, vec2, vec3, vec4, int, mat3, If, Loop, Break, Discard, select,
  dot, cross, normalize, length, inverseSqrt, pow, exp, log, log2, sqrt, sin, cos, atan, asin, acos, abs, sign, floor, fract, mod, min, max, reflect, negate, fwidth, dFdx, dFdy, varying, instanceIndex, vertexIndex, frontFacing,
  hash, interleavedGradientNoise, luminance, distance, diffuseColor, instancedBufferAttribute, instancedDynamicBufferAttribute, nodeObject, premultiplyAlpha, rotate, equirectUV, depth, output, viewportSharedTexture,
} = T;
export type N = any;
