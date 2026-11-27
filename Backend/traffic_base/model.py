from mesa import Model
from mesa.discrete_space import OrthogonalMooreGrid
from .agent import *
import json


class CityModel(Model):
    """
    Creates a model based on a city map.

    Args:
        N: Number of agents in the simulation
        seed: Random seed for the model
    """

    def __init__(self, N, seed=42):

        super().__init__(seed=seed)

        # Load the map dictionary. The dictionary maps the characters in the map file to the corresponding agent.
        dataDictionary = json.load(open("city_files/mapDictionary.json"))

        self.num_agents = N
        self.traffic_lights = []
        self.destinations = []

        # Load the map file. The map file is a text file where each character represents an agent.
        with open("city_files/intersection_city.txt") as baseFile:
            lines = baseFile.readlines()
            self.width = len(lines[0].strip())
            self.height = len(lines)

            self.grid = OrthogonalMooreGrid(
                [self.width, self.height], capacity=100, torus=False
            )

            # Goes through each character in the map file and creates the corresponding agent.
            for r, row in enumerate(lines):
                for c, col in enumerate(row.strip()):

                    cell = self.grid[(c, self.height - r - 1)]

                    if col in ["v", "^", ">", "<"]:
                        agent = Road(self, cell, dataDictionary[col])

                    elif col in ["S", "s"]:
                        agent = Traffic_Light(
                            self,
                            cell,
                            False if col == "S" else True,
                            int(dataDictionary[col]),
                        )
                        self.traffic_lights.append(agent)

                    elif col == "#":
                        agent = Obstacle(self, cell)

                    elif col == "D":
                        agent = Destination(self, cell)
                        self.destinations.append(cell)

        # The map has no arrow under a traffic light, so each light gets a Road
        # with the same direction as the road that leads into it
        for light in self.traffic_lights:
            Road(self, light.cell, self.find_incoming_direction(light.cell))

        # Cars start at the four corners of the map
        self.spawn_points = [
            (0, 0),
            (self.width - 1, 0),
            (0, self.height - 1),
            (self.width - 1, self.height - 1),
        ]
        self.spawn_cars()

        self.running = True

    def find_incoming_direction(self, cell):
        """Returns the direction of the neighbor road that points into this cell."""
        x, y = cell.coordinate
        for direction, (dx, dy) in DIRECTIONS.items():
            # The neighbor that would arrive here by moving in 'direction'
            nx, ny = x - dx, y - dy
            if nx < 0 or nx >= self.width or ny < 0 or ny >= self.height:
                continue
            for agent in self.grid[(nx, ny)].agents:
                if isinstance(agent, Road) and agent.direction == direction:
                    return direction
        return "Left"

    def spawn_cars(self):
        """Adds a car on every free spawn point. Returns how many were added."""
        added = 0
        for point in self.spawn_points:
            cell = self.grid[point]
            if not any(isinstance(agent, Car) for agent in cell.agents):
                # Each new car goes to a random destination
                destination = self.random.choice(self.destinations)
                Car(self, cell, destination)
                added += 1
        return added

    def step(self):
        """Advance the model by one step."""
        self.agents.shuffle_do("step")

        # Every 10 steps new cars are added
        if self.steps % 10 == 0:
            added = self.spawn_cars()
            # If no car could be added, the simulation ends
            if added == 0:
                self.running = False
                print(f"Simulation stopped at step {self.steps}")