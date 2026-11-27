#version 300 es
precision highp float;

in vec3 v_normal;

uniform vec4 u_diffuseColor;

out vec4 outColor;

void main() {
    // Simple "sun" direction so the faces of the cubes look different
    vec3 sunDirection = normalize(vec3(0.4, 1.0, 0.3));
    float light = 0.5 + 0.5 * max(dot(normalize(v_normal), sunDirection), 0.0);
    outColor = vec4(u_diffuseColor.rgb * light, u_diffuseColor.a);
}