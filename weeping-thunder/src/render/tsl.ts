// TSL's types fight real shader code, so the whole language is re-exported untyped from here.
import * as T from 'three/tsl';
export const {
  Fn, If, Loop, Break, Discard, Return, select, float, int, uint, bool, vec2, vec3, vec4, mat3, mat4, color, ivec2,
  uniform, uniformArray, attribute, varying, varyingProperty, texture, texture3D, cubeTexture, uv, vertexColor, instanceIndex, vertexIndex, instancedBufferAttribute, storage, instancedArray,
  positionLocal, positionWorld, positionView, positionGeometry, normalLocal, normalWorld, normalView, normalViewGeometry, normalGeometry, cameraPosition, cameraViewMatrix, cameraProjectionMatrix, cameraWorldMatrix, cameraProjectionMatrixInverse,
  modelWorldMatrix, modelWorldMatrixInverse, modelViewMatrix, modelViewProjection, modelNormalMatrix, screenUV, screenCoordinate, screenSize, frontFacing, faceDirection, transformNormalToView,
  sin, cos, tan, asin, acos, atan, abs, sign, floor, ceil, fract, round, mod, min, max, clamp, saturate, mix, step, smoothstep, pow, exp, exp2, log, log2, sqrt, inverseSqrt, length, distance, normalize, dot, cross, reflect, refract, negate, oneMinus, dFdx, dFdy, fwidth,
  mrt, output, outputStruct, property, context, If: IfNode, hash, time, deltaTime, bitAnd, shiftRight, textureLoad, textureSize, Switch, equal, not, and, or, all, any, trunc, floatBitsToUint,
} = T as any;
/** A value every shader agrees on (sun, air, eye, time): sent once for each picture. A plain `uniform` belongs to one thing being drawn, and is looked at and sent again for every single one. */
export const common = (v: any, t?: any) => (t ? T.uniform(v, t) : T.uniform(v) as any).setGroup(T.renderGroup), commonArray = (v: any, t: any) => (T.uniformArray(v, t) as any).setGroup(T.renderGroup);
export type N = any;
