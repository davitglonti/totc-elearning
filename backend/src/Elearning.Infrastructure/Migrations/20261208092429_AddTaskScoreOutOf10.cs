using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Elearning.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddTaskScoreOutOf10 : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "AiImprovementSuggestions",
                table: "StudentLessonTasks",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "ScoreOutOf10",
                table: "StudentLessonTasks",
                type: "integer",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "AiImprovementSuggestions",
                table: "StudentLessonTasks");

            migrationBuilder.DropColumn(
                name: "ScoreOutOf10",
                table: "StudentLessonTasks");
        }
    }
}
