#version 300 es
precision highp float;

in vec3 v_normal;
in vec4 v_color;

// Color of this object (used for the parts that are repainted, like the car body)
uniform vec4 u_diffuseColor;

out vec4 outColor;

void main() {
    // The alpha of the vertex color is a flag set by the OBJ loader:
    // 0 = use the object's color, 1 = use the material color, 2 = light that glows
    vec3 color = v_color.rgb;
    if (v_color.a < 0.5) {
        color = u_diffuseColor.rgb;
    }

    if (v_color.a > 1.5) {
        // Lights are not shaded, so they always look bright
        outColor = vec4(color, 1.0);
        return;
    }

    // Same simple "sun" as fs_basic.glsl
    vec3 sunDirection = normalize(vec3(0.4, 1.0, 0.3));
    float light = 0.5 + 0.5 * max(dot(normalize(v_normal), sunDirection), 0.0);
    outColor = vec4(color * light, 1.0);
}
