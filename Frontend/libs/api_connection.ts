/*
 * Functions to connect to an external API to get the coordinates of agents
 *
 * Gilberto Echeverria
 * 2026-09-04
 */


'use strict';

import { type Color } from '../libs/color.ts';
import { Object3DProgram } from './object3d_multi_shader';
import { Scene } from '../libs/scene_multi_shader.js';

// Define the agent server URI
const agent_server_uri = "http://localhost:8585/";

// Initialize arrays to store agents and obstacles
export const agents: Object3DProgram[] = [];
export const obstacles: Object3DProgram[] = [];
export const trafficLights: Object3DProgram[] = [];

// Colors of the traffic lights
const GREEN_LIGHT: Color = [0.1, 0.9, 0.2, 1];
const RED_LIGHT: Color = [0.95, 0.1, 0.1, 1];

// One neon color per destination. Each car uses the color of the place it is going.
// (No pure red or green, so cars are not confused with traffic lights.)
const DESTINATION_COLORS: Color[] = [
    [0.0, 0.9, 1.0, 1],    // cyan
    [1.0, 0.2, 0.8, 1],    // magenta
    [1.0, 0.85, 0.1, 1],   // yellow
    [1.0, 0.5, 0.1, 1],    // orange
    [0.6, 0.3, 1.0, 1],    // violet
    [0.7, 0.85, 1.0, 1],   // pale blue
];

export const destinations: Object3DProgram[] = [];

// Rotation around Y that turns a model facing +X toward each direction of the grid
// (the grid's y is the world's z)
const HEADING_ANGLES: Record<string, number> = {
    Right: 0,
    Up: -Math.PI / 2,
    Left: Math.PI,
    Down: Math.PI / 2,
};

function destinationColor(index: number): Color {
    return DESTINATION_COLORS[index % DESTINATION_COLORS.length];
}

// Define the data object to send to the server
const initData = {
    NAgents: 20,
    width: 28,
    height: 28
};


/* FUNCTIONS FOR THE INTERACTION WITH THE MESA SERVER */

/*
 * Initializes the agents model by sending a POST request to the agent server.
 */
export async function initAgentsModel() {
    try {
        // Send a POST request to the agent server to initialize the model
        let response = await fetch(agent_server_uri + "init", {
            method: 'POST',
            headers: { 'Content-Type':'application/json' },
            body: JSON.stringify(initData)
        });

        // Check if the response was successful
        if (response.ok) {
            // Parse the response as JSON and log the message
            let result = await response.json();
            console.log(result.message);
        }

    } catch (error) {
        // Log any errors that occur during the request
        console.log(error);
    }
}

/*
 * Retrieves the current positions of all agents from the agent server.
 */
export async function getAgents(
    scene: Scene,
    name: string,
) {
    try {
        // Send a GET request to the agent server to retrieve the agent positions
        let response = await fetch(agent_server_uri + "getAgents");

        // Check if the response was successful
        if (response.ok) {
            // Parse the response as JSON
            let result = await response.json();

            // Log the agent positions
            //console.log("getAgents positions: ", result.positions)

            // Check if the agents array is empty
            if (agents.length == 0) {
                // Create new agents and add them to the agents array
                for (const agent of result.positions) {
                    const newAgent = scene.duplicateObject(name + agent.id, name, destinationColor(agent.destination));
                    newAgent.id = agent.id;
                    newAgent.transforms.rr.y = HEADING_ANGLES[agent.heading];
                    newAgent.setPosition(agent.x, agent.y, agent.z);
                    // Store the initial position
                    newAgent['oldPosArray'] = newAgent.posArray;
                    agents.push(newAgent);
                }
                // Log the agents array
                //console.log("Agents:", agents);

            } else {
                // Update the positions of existing agents
                for (const agent of result.positions) {
                    const current_agent = agents.find((object3d) => object3d.id == agent.id);

                    // Check if the agent exists in the agents array
                    if(current_agent != undefined){
                        // Update the agent's position
                        current_agent.oldPosArray = current_agent.posArray;
                        current_agent.setPosition(agent.x, agent.y, agent.z);
                        current_agent.transforms.rr.y = HEADING_ANGLES[agent.heading];
                    } else {
                        // It's a new car that was just spawned, create it
                        const newAgent = scene.duplicateObject(name + agent.id, name, destinationColor(agent.destination));
                        newAgent.id = agent.id;
                        newAgent.transforms.rr.y = HEADING_ANGLES[agent.heading];
                        newAgent.setPosition(agent.x, agent.y, agent.z);
                        newAgent['oldPosArray'] = newAgent.posArray;
                        agents.push(newAgent);
                    }

                    //console.log("OLD: ", current_agent.oldPosArray,
                    //            " NEW: ", current_agent.posArray);
                }
            }

            // Remove the cars that reached their destination (the server no longer sends them)
            const ids = result.positions.map((agent: { id: string }) => agent.id);
            for (let i = agents.length - 1; i >= 0; i--) {
                if (!ids.includes(agents[i].id)) {
                    agents.splice(i, 1);
                }
            }
        }

    } catch (error) {
        // Log any errors that occur during the request
        console.log(error);
    }
}

/*
 * Retrieves the current positions of all obstacles from the agent server.
 */
export async function getObstacles(
    scene: Scene,
    name: string,
) {
    try {
        // Send a GET request to the agent server to retrieve the obstacle positions
        let response = await fetch(agent_server_uri + "getObstacles");

        // Check if the response was successful
        if (response.ok) {
            // Parse the response as JSON
            let result = await response.json();

            // Create new obstacles and add them to the obstacles array
            for (const obstacle of result.positions) {
                const newObstacle = scene.duplicateObject(name + obstacle.id, name, [0.5, 0.5, 0.5, 1]);
                newObstacle.id = obstacle.id;
                // Thinner and taller than a cell, so the buildings look separate
                newObstacle.transforms.s = {x: 0.8, y: 1.5, z: 0.8};
                // Raise it so the bottom stays on the floor
                newObstacle.setPosition(obstacle.x, 1.25, obstacle.z);
                obstacles.push(newObstacle);
            }
            // Log the obstacles array
            //console.log("Obstacles:", obstacles);
        }

    } catch (error) {
        // Log any errors that occur during the request
        console.log(error);
    }
}

/*
 * Updates the agent positions by sending a request to the agent server.
 */
export async function update(
    scene: Scene,
    name: string,
) {
    try {
        // Send a request to the agent server to update the agent positions
        let response = await fetch(agent_server_uri + "update");

        // Check if the response was successful
        if (response.ok) {
            // Retrieve the updated agent positions
            await getAgents(scene, name);
            await getTrafficLights(scene, name);
            // Log a message indicating that the agents have been updated
            //console.log("Updated agents");
        }

    } catch (error) {
        // Log any errors that occur during the request
        console.log(error);
    }
}

/*
 * Retrieves the traffic lights from the agent server.
 * The first time it creates them; after that it only updates their color.
 */
export async function getTrafficLights(
    scene: Scene,
    name: string,
) {
    try {
        let response = await fetch(agent_server_uri + "getTrafficLights");

        if (response.ok) {
            let result = await response.json();

            for (const light of result.positions) {
                // state true = green, false = red
                const color: Color = light.state ? GREEN_LIGHT : RED_LIGHT;
                const current_light = trafficLights.find((object3d) => object3d.id == light.id);

                if (current_light == undefined) {
                    const newLight = scene.duplicateObject(name + light.id, name, color);
                    newLight.id = light.id;
                    // Small cube hanging above the road, so the cars can pass under it
                    newLight.transforms.s = {x: 0.35, y: 0.35, z: 0.35};
                    newLight.setPosition(light.x, 1.6, light.z);
                    trafficLights.push(newLight);
                } else {
                    current_light.color = color;
                }
            }
        }

    } catch (error) {
        console.log(error);
    }
}

/*
 * Retrieves the destinations from the agent server and creates
 * a flat colored tile on each one.
 */
export async function getDestinations(
    scene: Scene,
    name: string,
) {
    try {
        let response = await fetch(agent_server_uri + "getDestinations");

        if (response.ok) {
            let result = await response.json();

            for (const destination of result.positions) {
                const tile = scene.duplicateObject(name + 'destination' + destination.id, name,
                                                   destinationColor(Number(destination.id)));
                tile.id = destination.id;
                // Thin tile lying on the floor
                tile.transforms.s = {x: 0.8, y: 0.1, z: 0.8};
                tile.setPosition(destination.x, 0.55, destination.z);
                destinations.push(tile);
            }
        }

    } catch (error) {
        console.log(error);
    }
}
